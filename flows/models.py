from django.db import models


class NetworkFlow(models.Model):
    # Core Tracking & Graph Segmentation Metadata
    subgraph_id = models.IntegerField(db_index=True, help_text="The 30-minute time bin index")
    flow_start = models.BigIntegerField(help_text="Timestamp in milliseconds")
    ipv4_src = models.GenericIPAddressField(help_text="Source IP Address")
    ipv4_dst = models.GenericIPAddressField(help_text="Destination IP Address")
    attack_category = models.CharField(max_length=50, default="Benign")
    label = models.IntegerField(help_text="0 for Benign, 1 for Attack")

    # The 26 Initial Structural Features
    l4_src_port = models.IntegerField()
    l4_dst_port = models.IntegerField()
    protocol = models.IntegerField()
    tcp_flags = models.IntegerField(default=0)
    l7_proto = models.FloatField(default=0.0)
    in_bytes = models.BigIntegerField()
    out_bytes = models.BigIntegerField()
    in_pkts = models.BigIntegerField()
    out_pkts = models.BigIntegerField()
    flow_duration_ms = models.BigIntegerField()
    src_to_dst_avg_throughput = models.BigIntegerField(default=0)
    dst_to_src_avg_throughput = models.BigIntegerField(default=0)
    min_ip_pkt_len = models.IntegerField(default=0)
    max_ip_pkt_len = models.IntegerField(default=0)
    retransmitted_in_bytes = models.BigIntegerField(default=0)
    retransmitted_in_pkts = models.BigIntegerField(default=0)
    retransmitted_out_bytes = models.BigIntegerField(default=0)
    retransmitted_out_pkts = models.BigIntegerField(default=0)
    duration_in = models.IntegerField(default=0)
    duration_out = models.IntegerField(default=0)
    client_tcp_flags = models.IntegerField(default=0)
    server_tcp_flags = models.IntegerField(default=0)
    min_ttl = models.IntegerField(default=0)
    max_ttl = models.IntegerField(default=0)
    longest_flow_pkt = models.IntegerField(default=0)
    shortest_flow_pkt = models.IntegerField(default=0)

    # ADDED: The 8 New Inter-Arrival Time (IAT) Metric Dimensions
    src_to_dst_iat_min = models.FloatField(default=0.0)
    src_to_dst_iat_max = models.FloatField(default=0.0)
    src_to_dst_iat_avg = models.FloatField(default=0.0)
    src_to_dst_iat_stddev = models.FloatField(default=0.0)

    dst_to_src_iat_min = models.FloatField(default=0.0)
    dst_to_src_iat_max = models.FloatField(default=0.0)
    dst_to_src_iat_avg = models.FloatField(default=0.0)
    dst_to_src_iat_stddev = models.FloatField(default=0.0)

    def __str__(self):
        return f"Subgraph {self.subgraph_id} | {self.ipv4_src} -> {self.ipv4_dst} ({self.attack_category})"