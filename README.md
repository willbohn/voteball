# Voteball simulator

An interactive page for the Voteball thesis (Robert M. Bohn, University of Louisville, 2026).
Can a third party win a few states, keep every candidate under 270 electoral votes, and then deadlock the House?

- Stage 1: pick an election (1992 to 2024, or a 2028 what-if), click states on the map, choose where the votes come from
  (S1 defections, S2 equal thirds, S3 nonvoters only, or a major-party stand-down), and see the vote bill and whether 270 is blocked.
- Stage 2: pick House seats and see whether any candidate reaches 26 state delegations, and whether the bloc can elect either candidate.

## Files

- `index.html`, `seats.csv`: the whole site. Static, no build step, works on GitHub Pages or any web server.
- `src/engine.js`: pricing rules and exact solvers used by the page.
- `src/template.html`: markup, styles and interface code. `src/build_page.py` joins it with `engine.js` and `data.json`.
- `src/build_pres.py`, `src/build_data.py`: rebuild the data from the underlying analysis folders (not in this repository).
- `src/test_engine.js`: checks the engine against the earlier analyses.

## How close to the thesis

The cheapest S1 plan matches thesis Table 5.2 in all nine elections (within 0.01%). S2 and S3 use public turnout tables for the
nonvoter pool and match within 0.01% in most years; the widest gaps are S3 2004 (0.75% low), S3 2020 (0.23% low) and S2 2012 (0.21% high).

## Sources

Returns: MIT Election Data and Science Lab. Turnout and voting-eligible population: US Elections Project and UF Election Lab.
2024 forecast checks: FiveThirtyEight. State outlines: us-atlas (US Census Bureau cartographic boundaries).
