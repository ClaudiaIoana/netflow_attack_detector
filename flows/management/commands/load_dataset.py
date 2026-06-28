import pandas as pd
from django.core.management.base import BaseCommand
from flows.models import NetworkFlow


class Command(BaseCommand):
    help = 'Ingest ONLY the 20% testing split of the NF-UNSW-NB15-v3 dataset partitioned by time-bins'

    def handle(self, *args, **kwargs):
        self.stdout.write('Clearing existing database entries...')
        NetworkFlow.objects.all().delete()

        self.stdout.write('Loading full dataset from file...')
        csv_path = 'C:\\Users\\Dell\\faculta\\disertatie\\NF-UNSW-NB15-v3.csv'
        df = pd.read_csv(csv_path, engine='pyarrow', dtype_backend='pyarrow')

        # CHANGED: Expanded to include all 34 presentation feature definitions
        feature_cols = [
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

        df[feature_cols] = df[feature_cols].fillna(0)

        # Create Graph IDs based on your 30-minute timeline logic
        df['TIMESTAMP'] = pd.to_datetime(df['FLOW_START_MILLISECONDS'], unit='ms')
        df['TIME_BIN'] = df['TIMESTAMP'].dt.floor('30min')

        grouped_bins = df.groupby('TIME_BIN')
        self.stdout.write(f'Detected {len(grouped_bins)} unique 30-minute time intervals.')

        subgraph_counter = 1
        total_ingested = 0

        for time_bin, group in grouped_bins:
            total_rows = len(group)
            if total_rows == 0:
                continue

            # Calculate the starting offset for the final 20% testing partition allocation
            test_split_limit = int(total_rows * 0.80)
            test_partition = group.iloc[test_split_limit:]  # Extracting the 20% subset

            if len(test_partition) == 0:
                continue

            self.stdout.write(
                f'Subgraph {subgraph_counter}: Isolating 20% test slice ({len(test_partition)} out of {total_rows} flows)...')
            flows_pool = []

            for _, row in test_partition.iterrows():
                flows_pool.append(NetworkFlow(
                    subgraph_id=subgraph_counter,
                    flow_start=int(row['FLOW_START_MILLISECONDS']),
                    ipv4_src=str(row['IPV4_SRC_ADDR']),
                    ipv4_dst=str(row['IPV4_DST_ADDR']),
                    attack_category=str(row.get('Attack', 'Benign')),
                    label=int(row['Label']),

                    l4_src_port=int(row['L4_SRC_PORT']),
                    l4_dst_port=int(row['L4_DST_PORT']),
                    protocol=int(row['PROTOCOL']),
                    tcp_flags=int(row['TCP_FLAGS']),
                    l7_proto=float(row['L7_PROTO']),
                    in_bytes=int(row['IN_BYTES']),
                    out_bytes=int(row['OUT_BYTES']),
                    in_pkts=int(row['IN_PKTS']),
                    out_pkts=int(row['OUT_PKTS']),
                    flow_duration_ms=int(row['FLOW_DURATION_MILLISECONDS']),
                    src_to_dst_avg_throughput=int(row['SRC_TO_DST_AVG_THROUGHPUT']),
                    dst_to_src_avg_throughput=int(row['DST_TO_SRC_AVG_THROUGHPUT']),
                    min_ip_pkt_len=int(row['MIN_IP_PKT_LEN']),
                    max_ip_pkt_len=int(row['MAX_IP_PKT_LEN']),
                    retransmitted_in_bytes=int(row['RETRANSMITTED_IN_BYTES']),
                    retransmitted_in_pkts=int(row['RETRANSMITTED_IN_PKTS']),
                    retransmitted_out_bytes=int(row['RETRANSMITTED_OUT_BYTES']),
                    retransmitted_out_pkts=int(row['RETRANSMITTED_OUT_PKTS']),
                    duration_in=int(row['DURATION_IN']),
                    duration_out=int(row['DURATION_OUT']),
                    client_tcp_flags=int(row['CLIENT_TCP_FLAGS']),
                    server_tcp_flags=int(row['SERVER_TCP_FLAGS']),
                    min_ttl=int(row['MIN_TTL']),
                    max_ttl=int(row['MAX_TTL']),
                    longest_flow_pkt=int(row['LONGEST_FLOW_PKT']),
                    shortest_flow_pkt=int(row['SHORTEST_FLOW_PKT']),

                    # ⚠️ IMPORTANT: Ensure you run a migrate if your database schema models don't have these declared fields yet!
                    src_to_dst_iat_min=float(row['SRC_TO_DST_IAT_MIN']),
                    src_to_dst_iat_max=float(row['SRC_TO_DST_IAT_MAX']),
                    src_to_dst_iat_avg=float(row['SRC_TO_DST_IAT_AVG']),
                    src_to_dst_iat_stddev=float(row['SRC_TO_DST_IAT_STDDEV']),
                    dst_to_src_iat_min=float(row['DST_TO_SRC_IAT_MIN']),
                    dst_to_src_iat_max=float(row['DST_TO_SRC_IAT_MAX']),
                    dst_to_src_iat_avg=float(row['DST_TO_SRC_IAT_AVG']),
                    dst_to_src_iat_stddev=float(row['DST_TO_SRC_IAT_STDDEV'])
                ))

            NetworkFlow.objects.bulk_create(flows_pool)
            total_ingested += len(flows_pool)
            subgraph_counter += 1

        self.stdout.write(self.style.SUCCESS(f'Successfully imported {total_ingested} records (15% Test Split).'))