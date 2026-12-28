      * GPU: what SCENE hands the GPU each frame, laid out as the
      * GPU reads it: one picture of four numbers to a pixel.
      *
      * WORLD is every node's matrix, column by column. NORMALS-TO
      * turns a node's normals into the world's (the cofactors of
      * its matrix, which is its inverse, turned, times its
      * determinant). VIEW is the camera and its lens in one.
       01 WORLD.
          05 WORLD-NODE OCCURS 64 TIMES.
             10 WORLD-COLUMN OCCURS 4 TIMES.
                15 WORLD-X         COMP-1.
                15 WORLD-Y         COMP-1.
                15 WORLD-Z         COMP-1.
                15 WORLD-W         COMP-1.
       01 NORMALS-TO.
          05 NORMALS-NODE OCCURS 64 TIMES.
             10 NORMALS-COLUMN OCCURS 3 TIMES.
                15 NORMALS-X       COMP-1.
                15 NORMALS-Y       COMP-1.
                15 NORMALS-Z       COMP-1.
       01 VIEW.
          05 VIEW-COLUMN OCCURS 4 TIMES.
             10 VIEW-X             COMP-1.
             10 VIEW-Y             COMP-1.
             10 VIEW-Z             COMP-1.
             10 VIEW-W             COMP-1.
      * Where the horizon crosses the middle of the screen, from -1
      * at the bottom to 1 at the top, and which way the camera is
      * turned, for the sky.
       01 HORIZON.
          05 HORIZON-Y             COMP-1.
          05 SKY-TURN              COMP-1.
