"""Print this PC's local network IP (for playing from a phone on the same WiFi)."""
import socket

s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
try:
    s.connect(("10.255.255.255", 1))  # no packet is sent; just picks the LAN interface
    print(s.getsockname()[0])
except OSError:
    print("THIS-PC-IP")
finally:
    s.close()
