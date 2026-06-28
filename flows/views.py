
from django.db import models

import os
import json
import socket
import threading
import numpy as np
import torch
from torch_geometric.utils import to_dense_adj
from sklearn.preprocessing import StandardScaler
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.core.cache import cache

from .models import NetworkFlow
from .nn_models import GAT


class NetworkFlowBatchView(APIView):
    def get(self, request):
        subgraph = request.query_params.get('subgraph', None)
        if not subgraph:
            return Response({"error": "Parameter 'subgraph' is required"}, status=status.HTTP_400_BAD_REQUEST)

        queryset = NetworkFlow.objects.filter(subgraph_id=subgraph)
        if not queryset.exists():
            return Response({"error": "Selected subgraph time window context not found"},
                            status=status.HTTP_404_NOT_FOUND)

        ips = set()
        for flow in queryset:
            ips.add(flow.ipv4_src)
            ips.add(flow.ipv4_dst)
        ip_map = {ip: idx for idx, ip in enumerate(sorted(list(ips)))}

        edge_index = []
        raw_edge_features = []
        y = []
        flow_details = []

        # --- FIND THIS ARRAY INSIDE YOUR STATIC BATCH PREDICT VIEW ---
        feature_keys = [
            'l4_src_port', 'l4_dst_port', 'protocol', 'tcp_flags', 'l7_proto',
            'in_bytes', 'out_bytes', 'in_pkts', 'out_pkts', 'flow_duration_ms',
            'src_to_dst_avg_throughput', 'dst_to_src_avg_throughput', 'min_ip_pkt_len',
            'max_ip_pkt_len', 'retransmitted_in_bytes', 'retransmitted_in_pkts',
            'retransmitted_out_bytes', 'retransmitted_out_pkts', 'duration_in',
            'duration_out', 'client_tcp_flags', 'server_tcp_flags', 'min_ttl',
            'max_ttl', 'longest_flow_pkt', 'shortest_flow_pkt',
            # FIXED: Added the 8 new IAT lowercase properties to match models.py
            'src_to_dst_iat_min', 'src_to_dst_iat_max', 'src_to_dst_iat_avg', 'src_to_dst_iat_stddev',
            'dst_to_src_iat_min', 'dst_to_src_iat_max', 'dst_to_src_iat_avg', 'dst_to_src_iat_stddev'
        ]

        for flow in queryset:
            src_idx = ip_map[flow.ipv4_src]
            dst_idx = ip_map[flow.ipv4_dst]

            edge_index.append([src_idx, dst_idx])

            attrs = [getattr(flow, field) for field in feature_keys]
            raw_edge_features.append(attrs)

            y.append(flow.label)

            # Expanded dictionary containing all properties for the frontend modal inspect window
            flow_details.append({
                "id": flow.id,
                "ipv4_src": flow.ipv4_src,
                "ipv4_dst": flow.ipv4_dst,
                "attack_category": flow.attack_category,
                "label": flow.label,
                "protocol": flow.protocol,
                "in_bytes": flow.in_bytes,
                "in_pkts": flow.in_pkts,
                "l4_src_port": flow.l4_src_port,
                "l4_dst_port": flow.l4_dst_port,
                "flow_start": flow.flow_start,

                # --- NEW FEATURE INCLUSIONS ---
                "out_bytes": flow.out_bytes,
                "out_pkts": flow.out_pkts,
                "l7_proto": flow.l7_proto,
                "tcp_flags": flow.tcp_flags,
                "flow_duration_ms": flow.flow_duration_ms,
                "src_to_dst_avg_throughput": flow.src_to_dst_avg_throughput,
                "dst_to_src_avg_throughput": flow.dst_to_src_avg_throughput,
                "min_ip_pkt_len": flow.min_ip_pkt_len,
                "max_ip_pkt_len": flow.max_ip_pkt_len,
                "retransmitted_in_bytes": flow.retransmitted_in_bytes,
                "retransmitted_in_pkts": flow.retransmitted_in_pkts,
                "retransmitted_out_bytes": flow.retransmitted_out_bytes,
                "retransmitted_out_pkts": flow.retransmitted_out_pkts,
                "duration_in": flow.duration_in,
                "duration_out": flow.duration_out,
                "client_tcp_flags": flow.client_tcp_flags,
                "server_tcp_flags": flow.server_tcp_flags,
                "min_ttl": flow.min_ttl,
                "max_ttl": flow.max_ttl,
                "longest_flow_pkt": flow.longest_flow_pkt,
                "shortest_flow_pkt": flow.shortest_flow_pkt
            })

            # Safeguard calculation parameters against small arrays
        if len(raw_edge_features) > 1:
            scaler = StandardScaler()
            scaled_edge_attr = scaler.fit_transform(raw_edge_features).tolist()
        elif len(raw_edge_features) == 1:
            # If only 1 record exists, normalization variance defaults to zero values
            scaled_edge_attr = [[0.0] * len(feature_keys)]
        else:
            scaled_edge_attr = []

        return Response({
            "subgraph_id": int(subgraph),
            "total_nodes": len(ip_map),
            "total_edges": len(edge_index),
            "node_list": list(ip_map.keys()),
            "edge_index": edge_index,
            "edge_attr": scaled_edge_attr,
            "y": y,
            "flows": flow_details
        })


class BatchMetaView(APIView):
    def get(self, request):
        # Calculate how many rows belong to each subgraph ID
        subgraph_counts = {}
        queryset = NetworkFlow.objects.values('subgraph_id').annotate(count=models.Count('id'))
        for item in queryset:
            subgraph_counts[item['subgraph_id']] = item['count']

        distinct_subgraphs = NetworkFlow.objects.values('subgraph_id').distinct().count()
        total_records = NetworkFlow.objects.count()

        return Response({
            "total_records": total_records,
            "total_batches": distinct_subgraphs,
            "batch_counts": subgraph_counts  # Key-value map: { "1": 17843, "2": 12400, ... }
        })

class NetworkFlowPredictView(APIView):
    """
    Loads saved server weights and scores flows inside a subgraph using GPU-accelerated GAT inference.
    """

    def get(self, request):
        subgraph_id = request.query_params.get('subgraph', None)
        if not subgraph_id:
            return Response({"error": "Parameter 'subgraph' is required"}, status=status.HTTP_400_BAD_REQUEST)

        queryset = NetworkFlow.objects.filter(subgraph_id=subgraph_id).order_by('id')
        if not queryset.exists():
            return Response({"error": "Subgraph data context not found"}, status=status.HTTP_404_NOT_FOUND)

        # --- FIND THIS ARRAY INSIDE YOUR STATIC BATCH PREDICT VIEW ---
        feature_keys = [
            'l4_src_port', 'l4_dst_port', 'protocol', 'tcp_flags', 'l7_proto',
            'in_bytes', 'out_bytes', 'in_pkts', 'out_pkts', 'flow_duration_ms',
            'src_to_dst_avg_throughput', 'dst_to_src_avg_throughput', 'min_ip_pkt_len',
            'max_ip_pkt_len', 'retransmitted_in_bytes', 'retransmitted_in_pkts',
            'retransmitted_out_bytes', 'retransmitted_out_pkts', 'duration_in',
            'duration_out', 'client_tcp_flags', 'server_tcp_flags', 'min_ttl',
            'max_ttl', 'longest_flow_pkt', 'shortest_flow_pkt',
            # FIXED: Added the 8 new IAT lowercase properties to match models.py
            'src_to_dst_iat_min', 'src_to_dst_iat_max', 'src_to_dst_iat_avg', 'src_to_dst_iat_stddev',
            'dst_to_src_iat_min', 'dst_to_src_iat_max', 'dst_to_src_iat_avg', 'dst_to_src_iat_stddev'
        ]

        raw_edge_features = []
        flow_details = []
        for flow in queryset:
            attrs = [getattr(flow, field) for field in feature_keys]
            raw_edge_features.append(attrs)

            flow_details.append({
                "id": flow.id,
                "ipv4_src": flow.ipv4_src,
                "l4_src_port": flow.l4_src_port,
                "ipv4_dst": flow.ipv4_dst,
                "l4_dst_port": flow.l4_dst_port,
                "protocol": flow.protocol,
                "attack_category": flow.attack_category,
                "true_label": flow.label,

                # Pre-populating remaining optional metrics for detailed popups
                "out_bytes": flow.out_bytes,
                "out_pkts": flow.out_pkts,
                "l7_proto": flow.l7_proto,
                "tcp_flags": flow.tcp_flags,
                "flow_duration_ms": flow.flow_duration_ms,
                "src_to_dst_avg_throughput": flow.src_to_dst_avg_throughput,
                "dst_to_src_avg_throughput": flow.dst_to_src_avg_throughput,
                "min_ip_pkt_len": flow.min_ip_pkt_len,
                "max_ip_pkt_len": flow.max_ip_pkt_len,
                "retransmitted_in_bytes": flow.retransmitted_in_bytes,
                "retransmitted_in_pkts": flow.retransmitted_in_pkts,
                "retransmitted_out_bytes": flow.retransmitted_out_bytes,
                "retransmitted_out_pkts": flow.retransmitted_out_pkts,
                "duration_in": flow.duration_in,
                "duration_out": flow.duration_out,
                "client_tcp_flags": flow.client_tcp_flags,
                "server_tcp_flags": flow.server_tcp_flags,
                "min_ttl": flow.min_ttl,
                "max_ttl": flow.max_ttl,
                "longest_flow_pkt": flow.longest_flow_pkt,
                "shortest_flow_pkt": flow.shortest_flow_pkt
            })

        num_nodes = len(raw_edge_features)

        # Rebuild Causal Edge Indices
        nodes = np.arange(num_nodes)
        if num_nodes == 1:
            src = nodes
            dst = nodes
        else:
            src = np.concatenate([nodes[:-1], nodes])
            dst = np.concatenate([nodes[1:], nodes])

        edge_index_tensor = torch.tensor(np.stack([src, dst]), dtype=torch.long)

        # Scale Features
        scaler = StandardScaler()
        scaled_features = scaler.fit_transform(raw_edge_features)

        # --- GPU ALLOCATION STRATEGY ---
        # Automatically detect and use CUDA device if available
        device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')

        # Ship input tensors straight to the target device
        x_tensor = torch.tensor(scaled_features, dtype=torch.float32).to(device)
        adj_mat = to_dense_adj(edge_index_tensor, max_num_nodes=num_nodes).squeeze(0).to(device)

        # Initialize GAT architecture model and transfer its structures to the device
        model = GAT(in_features=34, n_hidden=32, n_heads=8, num_classes=2, concat=True).to(device)

        model_weight_name = "C:\\Users\\Dell\\PycharmProjects\\DjangoProject\\gat_malware_detector_v3_22.pth"
        if not os.path.exists(model_weight_name):
            model_weight_name = "C:\\Users\\Dell\\PycharmProjects\\DjangoProject\\gat_malware_detector_v3_22.pth"

        try:
            # Load weights safely onFvto the designated hardware device
            model.load_state_dict(torch.load(model_weight_name, map_location=device, weights_only=True))
        except FileNotFoundError:
            return Response({"error": f"Weights file '{model_weight_name}' missing from root directory."},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        model.eval()

        # Run Inference directly inside the GPU execution scope
        with torch.no_grad():
            output = model(x_tensor, adj_mat)
            predictions = output.argmax(dim=1).cpu().tolist()  # Move results back to CPU for serialization

        # Merge Predictions into API Response Object
        for i, pred in enumerate(predictions):
            flow_details[i]["predicted_label"] = pred

        return Response({
            "subgraph_id": int(subgraph_id),
            "total_records": num_nodes,
            "predictions": flow_details
        })

BIND_IP = "127.0.0.1"
BIND_PORT = 9995

buffer_lock = threading.Lock()
live_raw_buffer = []  # Stores incoming raw data sequentially without auto-running GAT


def start_udp_receiver():
    """
    Background worker that solely collects live flows from the socket
    and holds them in a volatile cache list layout for the frontend to display.
    """
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.bind((BIND_IP, BIND_PORT))
    print(f"[*] Live Traffic Receiver Online. Listening on {BIND_IP}:{BIND_PORT}...")

    while True:
        try:
            data, _ = sock.recvfrom(8192)
            flow_record = json.loads(data.decode('utf-8'))

            with buffer_lock:
                # Add unique identifier tracking indexes manually
                flow_record["id"] = len(live_raw_buffer)
                # Keep true class but ensure prediction slot remains empty/null initially
                flow_record["predicted_label"] = None

                live_raw_buffer.append(flow_record)

                # Cap memory footprint cache container length to most recent 500 rows
                if len(live_raw_buffer) > 3500:
                    live_raw_buffer.pop(0)

                # Expose the raw accumulating logs to the cache
                cache.set('live_stream_raw_flows', live_raw_buffer, timeout=30)

        except Exception as e:
            print(f"[-] Receiver packet error: {str(e)}")


# Launch the listener thread daemon safely
if not any(t.name == "LiveRawReceiverThread" for t in threading.enumerate()):
    threading.Thread(target=start_udp_receiver, name="LiveRawReceiverThread", daemon=True).start()


# --- ENDPOINTS ---

class LiveTelemetryFeedView(APIView):
    """
    HTTP GET: Polls the unpredicted raw streams and standardizes
    dictionary properties for React rendering engines.
    """

    def get(self, request):
        raw_flows = cache.get('live_stream_raw_flows', [])
        normalized_flows = []

        for flow in raw_flows:
            normalized_flows.append({
                # CRITICAL FIX: Extract value regardless of case to prevent React table blank rows
                "id": flow.get("id"),
                "ipv4_src": flow.get("IPV4_SRC_ADDR", flow.get("ipv4_src", "0.0.0.0")),
                "l4_src_port": int(flow.get("L4_SRC_PORT", flow.get("l4_src_port", 0))),
                "ipv4_dst": flow.get("IPV4_DST_ADDR", flow.get("ipv4_dst", "0.0.0.0")),
                "l4_dst_port": int(flow.get("L4_DST_PORT", flow.get("l4_dst_port", 0))),
                "protocol": int(flow.get("PROTOCOL", flow.get("protocol", 0))),
                "attack_category": flow.get("Attack_Category", flow.get("attack_category", "Benign")),
                "true_label": int(flow.get("GROUND_TRUTH_LABEL", flow.get("true_label", 0))),
                "predicted_label": flow.get("predicted_label", None)
            })

        return Response({"status": "Streaming", "flows": normalized_flows})


class LiveStreamPredictView(APIView):
    """
    HTTP POST: Triggered ONLY when the user clicks 'Try Model'.
    Bundles whatever batch of flows is currently on screen into a GAT subgraph.
    """

    def post(self, request):
        global live_raw_buffer

        with buffer_lock:
            if not live_raw_buffer:
                return Response({"error": "No traffic flows accumulated on screen to evaluate yet."},
                                status=status.HTTP_400_BAD_REQUEST)

            # Snap snapshot copy of current workspace to protect batch isolation bounds
            batch_snapshot = list(live_raw_buffer)

        # Inside class LiveStreamPredictView(APIView) -> post()
        feature_keys = [
            'L4_SRC_PORT', 'L4_DST_PORT', 'PROTOCOL', 'TCP_FLAGS', 'L7_PROTO',
            'IN_BYTES', 'OUT_BYTES', 'IN_PKTS', 'OUT_PKTS', 'FLOW_DURATION_MILLISECONDS',
            'SRC_TO_DST_AVG_THROUGHPUT', 'DST_TO_SRC_AVG_THROUGHPUT', 'MIN_IP_PKT_LEN',
            'MAX_IP_PKT_LEN', 'RETRANSMITTED_IN_BYTES', 'RETRANSMITTED_IN_PKTS',
            'RETRANSMITTED_OUT_BYTES', 'RETRANSMITTED_OUT_PKTS', 'DURATION_IN',
            'DURATION_OUT', 'CLIENT_TCP_FLAGS', 'SERVER_TCP_FLAGS', 'MIN_TTL',
            'MAX_TTL', 'LONGEST_FLOW_PKT', 'SHORTEST_FLOW_PKT',
            'SRC_TO_DST_IAT_MIN', 'SRC_TO_DST_IAT_MAX', 'SRC_TO_DST_IAT_AVG', 'SRC_TO_DST_IAT_STDDEV',
            'DST_TO_SRC_IAT_MIN', 'DST_TO_SRC_IAT_MAX', 'DST_TO_SRC_IAT_AVG', 'DST_TO_SRC_IAT_STDDEV'
        ]

        try:
            # 1. Parse metrics vectors
            raw_features = []
            for f in batch_snapshot:
                raw_features.append([float(f.get(key, 0)) for key in feature_keys])

            num_nodes = len(raw_features)

            # 2. Rebuild Causal Graph Topology (t -> t+1 + self loops)
            nodes = np.arange(num_nodes)
            if num_nodes == 1:
                src, dst = nodes, nodes
            else:
                src = np.concatenate([nodes[:-1], nodes])
                dst = np.concatenate([nodes[1:], nodes])
            edge_index_tensor = torch.tensor(np.stack([src, dst]), dtype=torch.long)

            # 3. Scale batch characteristics
            scaler = StandardScaler()
            scaled_features = scaler.fit_transform(raw_features)

            # 4. Ship tensor operations to GPU
            device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
            x_tensor = torch.tensor(scaled_features, dtype=torch.float32).to(device)
            adj_mat = to_dense_adj(edge_index_tensor, max_num_nodes=num_nodes).squeeze(0).to(device)

            # 5. Build GAT network and load server weights
            model = GAT(in_features=34, n_hidden=32, n_heads=8, num_classes=2, concat=True).to(device)
            model_weight_name = "gat_best_model_v3.pth" if os.path.exists(
                "gat_best_model_v3.pth") else "gat_malware_detector_v3_22.pth"

            model.load_state_dict(torch.load(model_weight_name, map_location=device, weights_only=True))
            model.eval()

            # 6. Execute model inference evaluation
            with torch.no_grad():
                output = model(x_tensor, adj_mat)
                predictions = output.argmax(dim=1).cpu().tolist()

            # 7. Map classifications back into your display payload
            predicted_flows = []
            for idx, flow in enumerate(batch_snapshot):
                predicted_flows.append({
                    "id": flow.get("id"),
                    "ipv4_src": flow.get("IPV4_SRC_ADDR"),
                    "l4_src_port": int(flow.get("L4_SRC_PORT", 0)),
                    "ipv4_dst": flow.get("IPV4_DST_ADDR"),
                    "l4_dst_port": int(flow.get("L4_DST_PORT", 0)),
                    "protocol": int(flow.get("PROTOCOL", 0)),
                    "attack_category": flow.get("Attack_Category", "Benign"),
                    "true_label": int(flow.get("GROUND_TRUTH_LABEL", 0)),
                    "predicted_label": int(predictions[idx])  # Insert computed outputs
                })

            return Response({
                "status": "Inference Complete",
                "flows": predicted_flows
            }, status=status.HTTP_200_OK)

        except Exception as e:
            return Response({"error": f"GAT execution failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class ResetLiveStreamView(APIView):
    """ Wipes live accumulation history """

    def post(self, request):
        global live_raw_buffer
        with buffer_lock:
            live_raw_buffer = []
        cache.delete('live_stream_raw_flows')
        return Response({"status": "Cleared"})
