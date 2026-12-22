Stockfish chess engine
======================

stockfish.js and stockfish.wasm in this folder are an unmodified build of
Stockfish 19 (lite, single-threaded WebAssembly) from the "stockfish" npm
package, version 19.0.2.

License: GNU General Public License v3 (see COPYING.txt in this folder).

Corresponding source code:
  - stockfish.js (WebAssembly port): https://github.com/nmrugg/stockfish.js
  - Stockfish engine:                https://github.com/official-stockfish/Stockfish

ChessAna runs the engine in a separate Web Worker and talks to it over the
UCI text protocol.
