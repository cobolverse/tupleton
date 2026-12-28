      * TILES: the town's ground, a tile to a texel, as the page lays
      * it out. A tile is a lot (an 8 KB page's plot, and how full
      * the page is), a street, the water, or the rail bed; the rest
      * is park. HOVER is the tile under the pointer.
       01 TOWN-MAP.
          05 MAP-ROW OCCURS 96 TIMES.
             10 MAP-SPOT OCCURS 96 TIMES.
                15 MAP-LOT         COMP-1.
                15 MAP-STREET      COMP-1.
                15 MAP-WATER       COMP-1.
                15 MAP-RAIL        COMP-1.
       01 HOVER.
          05 GRID-SHOW             COMP-1.
          05 HOVER-X               COMP-1.
          05 HOVER-Z               COMP-1.
