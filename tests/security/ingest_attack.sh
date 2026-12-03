#!/bin/bash
U=https://ppegbmqkcdwopakewetl.supabase.co; K=sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0
call(){ curl -s -m 25 -X POST "$U/rest/v1/rpc/sec_ingest_findings" -H "apikey: $K" -H "Authorization: Bearer $K" -H "Content-Type: application/json" -d "$1"; echo; }
echo "1 wrong key           : $(call '{"p_key":"guess","p_tool":"osv","p_findings":[]}')"
echo "2 right key, 3 items  : $(call '{"p_key":"blackbox-temp-key-0123456789abcdef","p_tool":"osv","p_findings":[{"rule":"GHSA-x","severity":"error","object":"pkg-a@1.0.0","detail":"d1"},{"rule":"GHSA-y","severity":"moderate","object":"pkg-b@2.0.0"},{"rule":"GHSA-x","severity":"error","object":"pkg-a@1.0.0"}]}')"
echo "3 same again          : $(call '{"p_key":"blackbox-temp-key-0123456789abcdef","p_tool":"osv","p_findings":[{"rule":"GHSA-x","severity":"error","object":"pkg-a@1.0.0"},{"rule":"GHSA-y","severity":"moderate","object":"pkg-b@2.0.0"}]}')"
echo "4 one disappeared     : $(call '{"p_key":"blackbox-temp-key-0123456789abcdef","p_tool":"osv","p_findings":[{"rule":"GHSA-x","severity":"error","object":"pkg-a@1.0.0"}]}')"
echo "5 unknown tool        : $(call '{"p_key":"blackbox-temp-key-0123456789abcdef","p_tool":"rm-rf","p_findings":[]}')"
echo "6 not an array        : $(call '{"p_key":"blackbox-temp-key-0123456789abcdef","p_tool":"osv","p_findings":{"a":1}}')"
