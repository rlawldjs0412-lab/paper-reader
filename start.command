#!/bin/zsh
cd "${0:A:h}"
python3 -m http.server 8765 --bind 127.0.0.1 &
server_pid=$!
sleep 1
open http://127.0.0.1:8765
wait $server_pid
