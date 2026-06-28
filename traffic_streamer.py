
import pandas as pd
import numpy as np
import socket
import json
import time
import sys

# --- CONFIGURATION AREA ---
CSV_PATH = "C:\\Users\\Dell\\faculta\\disertatie\\NF-UNSW-NB15-v3.csv"
TARGET_IP = "127.0.0.1"
TARGET_PORT = 9995
STREAM_DELAY_SEC = 0.25  # Adjust delay to control live dashboard scroll speed

# The exact 26 input features expected by your trained GAT architecture
# Change from 26 to 34 elements
FEATURE_COLS = [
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


def stream_test_netflows():
    print(f"[*] Loading presentation dataset: {CSV_PATH}")
    try:
        # Load using standard pandas with pyarrow speed configurations
        df = pd.read_csv(CSV_PATH, engine='pyarrow', dtype_backend='pyarrow')
    except FileNotFoundError:
        print(f"[-] Error: Could not find '{CSV_PATH}' in your root folder.")
        sys.exit(1)

    print("[*] Replicating Notebook split parameters...")
    # Convert Time and Create Chronological Bins exactly matching your notebook
    df['TIMESTAMP'] = pd.to_datetime(df['FLOW_START_MILLISECONDS'], unit='ms')
    df['TIME_BIN'] = df['TIMESTAMP'].dt.floor('30min')

    # Find the precise index separating the 85% train timeline from the 15% test timeline
    unique_bins = np.sort(df['TIME_BIN'].unique())
    split_idx = int(len(unique_bins) * 0.85)
    train_bins = unique_bins[:split_idx]

    # Isolate strictly the unseen test split rows
    df_test = df[~df['TIME_BIN'].isin(train_bins)].copy()
    print(f"[+] Successfully isolated Test Split. Streaming {len(df_test):,} unseen rows.")

    # Setup the UDP Client Socket
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)

    print(f"[*] Starting live-simulated test stream to {TARGET_IP}:{TARGET_PORT}...")
    print("[*] Press Ctrl+C to terminate the presentation broadcast stream.")
    time.sleep(2)

    try:
        # Loop through the test rows only
        for index, row in df_test.iterrows():
            flow_payload = row[FEATURE_COLS].to_dict()

            # Map standard routing strings so the React UI can print columns properly
            flow_payload['IPV4_SRC_ADDR'] = str(df_test.at[index, 'IPV4_SRC_ADDR'])
            flow_payload['IPV4_DST_ADDR'] = str(df_test.at[index, 'IPV4_DST_ADDR'])

            # Map labels and textual classification sub-keys
            if 'Label' in df_test.columns:
                flow_payload['GROUND_TRUTH_LABEL'] = int(df_test.at[index, 'Label'])
            if 'Attack_Category' in df_test.columns:
                flow_payload['Attack_Category'] = str(df_test.at[index, 'Attack_Category'])
            else:
                flow_payload['Attack_Category'] = "Benign" if flow_payload['GROUND_TRUTH_LABEL'] == 0 else "Malware"

            # Serialize payload to JSON byte string and blast it out
            json_data = json.dumps(flow_payload).encode('utf-8')
            sock.sendto(json_data, (TARGET_IP, TARGET_PORT))

            print(
                f"[LIVE TEST STREAM] Row #{index} | {flow_payload['IPV4_SRC_ADDR']} -> {flow_payload['IPV4_DST_ADDR']} | Label: {flow_payload['GROUND_TRUTH_LABEL']}")
            time.sleep(STREAM_DELAY_SEC)

    except KeyboardInterrupt:
        print("\n[*] Streaming paused manually.")
    finally:
        sock.close()


if __name__ == "__main__":
    stream_test_netflows()