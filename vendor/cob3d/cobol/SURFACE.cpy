      * SURFACE: what a vertex program hands the material, for
      * each point on a triangle: where it is in the world, which
      * way it faces, which way its texture's grain runs, and where
      * it is on its texture, with how many texture units a unit of
      * the world covers there. The GPU blends them across the face.
       01 SPOT.
          05 SPOT-X                COMP-1.
          05 SPOT-Y                COMP-1.
          05 SPOT-Z                COMP-1.
       01 FACING.
          05 FACING-X              COMP-1.
          05 FACING-Y              COMP-1.
          05 FACING-Z              COMP-1.
       01 GRAIN.
          05 GRAIN-X               COMP-1.
          05 GRAIN-Y               COMP-1.
          05 GRAIN-Z               COMP-1.
          05 GRAIN-W               COMP-1.
       01 TEXTURE-AT.
          05 TEX-U                 COMP-1.
          05 TEX-V                 COMP-1.
          05 TEX-RATE              COMP-1.
