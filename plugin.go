//go:build wasip1

package main

import (
	"encoding/json"
	"os"
)

// Extism offsets refer to host-managed memory, separate from Go's heap.
//
//go:wasmimport extism:host/env input_length
func length() uint64

//go:wasmimport extism:host/env input_load_u8
func load(i uint64) uint32

//go:wasmimport extism:host/env alloc
func alloc(n uint64) uint64

//go:wasmimport extism:host/env store_u8
func store(i uint64, v uint32)

//go:wasmimport extism:host/env output_set
func output(p, n uint64)

//go:wasmimport extism:host/env error_set
func failure(p uint64)

func send(b []byte) uint64 {
	p := alloc(uint64(len(b)))
	for i, v := range b {
		store(p+uint64(i), uint32(v))
	}
	return p
}

//go:wasmexport nd_lyrics_get_lyrics
func lyrics() int32 {
	var req struct {
		Track struct {
			Track
			ID string
		}
	}
	b := make([]byte, length())
	for i := range b {
		b[i] = byte(load(uint64(i)))
	}
	if e := json.Unmarshal(b, &req); e != nil {
		failure(send([]byte(e.Error())))
		return -1
	}
	f := os.DirFS("/storage")
	items := tvChart(f, req.Track.ID, req.Track.Track)
	if len(items) == 0 {
		v, e := resolve(req.Track.Track, f, Local{f})
		if e != nil {
			failure(send([]byte(e.Error())))
			return -1
		}
		if v != "" {
			items = append(items, map[string]string{"text": v, "lang": "und"})
		}
	}
	data, _ := json.Marshal(map[string]any{"lyrics": items})
	output(send(data), uint64(len(data)))
	return 0
}
func main() {}
