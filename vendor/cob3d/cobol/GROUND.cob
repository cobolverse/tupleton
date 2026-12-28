       IDENTIFICATION DIVISION.
       PROGRAM-ID. GROUND.
      * A vertex program with no model: two triangles that make a
      * square of ground, GROUND-SIZE across, round where the camera
      * looks. COBBLES paints it.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 GROUND-SIZE              COMP-1 VALUE 240.
       01 GROUND-LEVEL             COMP-1 VALUE 0.
       LOCAL-STORAGE SECTION.
       01 CORNER                   PIC S9(9) COMP-5.
       LINKAGE SECTION.
       01 VERTEX.
          05 VERTEX-NO             PIC S9(9) COMP-5.
       COPY GPU.
       01 SCENE-CENTRE.
          05 CENTRE-X              COMP-1.
          05 CENTRE-Z              COMP-1.
       01 PLACE.
          05 CLIP-X                COMP-1.
          05 CLIP-Y                COMP-1.
          05 CLIP-Z                COMP-1.
          05 CLIP-W                COMP-1.
       01 SPOT.
          05 SPOT-X                COMP-1.
          05 SPOT-Y                COMP-1.
          05 SPOT-Z                COMP-1.
       PROCEDURE DIVISION USING VERTEX PLACE SPOT.
       LAY-THE-GROUND.
      *    Corners 0 1 2 and 2 1 3 of a square, turning anticlockwise
      *    as seen from above.
           EVALUATE VERTEX-NO
               WHEN 0 MOVE 0 TO CORNER
               WHEN 1 MOVE 2 TO CORNER
               WHEN 2 MOVE 1 TO CORNER
               WHEN 3 MOVE 1 TO CORNER
               WHEN 4 MOVE 2 TO CORNER
               WHEN OTHER MOVE 3 TO CORNER
           END-EVALUATE
           COMPUTE SPOT-X = CENTRE-X + GROUND-SIZE
                          * (FUNCTION MOD(CORNER, 2) - 0.5)
           COMPUTE SPOT-Z = CENTRE-Z + GROUND-SIZE
                          * (FUNCTION INTEGER(CORNER / 2) - 0.5)
           MOVE GROUND-LEVEL TO SPOT-Y
           COMPUTE CLIP-X = VIEW-X(1) * SPOT-X + VIEW-X(2) * SPOT-Y
                          + VIEW-X(3) * SPOT-Z + VIEW-X(4)
           COMPUTE CLIP-Y = VIEW-Y(1) * SPOT-X + VIEW-Y(2) * SPOT-Y
                          + VIEW-Y(3) * SPOT-Z + VIEW-Y(4)
           COMPUTE CLIP-Z = VIEW-Z(1) * SPOT-X + VIEW-Z(2) * SPOT-Y
                          + VIEW-Z(3) * SPOT-Z + VIEW-Z(4)
           COMPUTE CLIP-W = VIEW-W(1) * SPOT-X + VIEW-W(2) * SPOT-Y
                          + VIEW-W(3) * SPOT-Z + VIEW-W(4)
           GOBACK.
