       IDENTIFICATION DIVISION.
       PROGRAM-ID. FIELD.
      *----------------------------------------------------------------
      * The ground: one great square, two triangles, flat at y = 0,
      * far wider than the works so that the basin runs on into the
      * haze. LAND paints it, pixel by pixel.
      *----------------------------------------------------------------
       DATA DIVISION.
       LOCAL-STORAGE SECTION.
       01 CORNER                   PIC S9(9) COMP-5.
       01 U                        COMP-1.
       01 V                        COMP-1.
       01 COLUMN-1.
          05 M1-X                  COMP-1.
          05 M1-Y                  COMP-1.
          05 M1-Z                  COMP-1.
          05 M1-W                  COMP-1.
       01 COLUMN-2.
          05 M2-X                  COMP-1.
          05 M2-Y                  COMP-1.
          05 M2-Z                  COMP-1.
          05 M2-W                  COMP-1.
       01 COLUMN-3.
          05 M3-X                  COMP-1.
          05 M3-Y                  COMP-1.
          05 M3-Z                  COMP-1.
          05 M3-W                  COMP-1.
       01 COLUMN-4.
          05 M4-X                  COMP-1.
          05 M4-Y                  COMP-1.
          05 M4-Z                  COMP-1.
          05 M4-W                  COMP-1.
       LINKAGE SECTION.
       01 VERTEX.
          05 VERTEX-NO             PIC S9(9) COMP-5.
          05 INSTANCE-NO           PIC S9(9) COMP-5.
       COPY GPU.
       01 REACH                    COMP-1.
       01 PLACE.
          05 CLIP-X                COMP-1.
          05 CLIP-Y                COMP-1.
          05 CLIP-Z                COMP-1.
          05 CLIP-W                COMP-1.
       COPY SURFACE.
       PROCEDURE DIVISION USING VERTEX PLACE SPOT FACING.
       LAY-THE-GROUND.
           COMPUTE CORNER = FUNCTION MOD(VERTEX-NO, 6)
           EVALUATE CORNER
               WHEN 0 MOVE -1 TO U MOVE -1 TO V
               WHEN 1 MOVE -1 TO U MOVE 1 TO V
               WHEN 2 MOVE 1 TO U MOVE 1 TO V
               WHEN 3 MOVE -1 TO U MOVE -1 TO V
               WHEN 4 MOVE 1 TO U MOVE 1 TO V
               WHEN OTHER MOVE 1 TO U MOVE -1 TO V
           END-EVALUATE
           COMPUTE SPOT-X = U * REACH
           MOVE 0 TO SPOT-Y
           COMPUTE SPOT-Z = V * REACH
           MOVE 0 TO FACING-X FACING-Z
           MOVE 1 TO FACING-Y
           MOVE VIEW-COLUMN(1) TO COLUMN-1
           MOVE VIEW-COLUMN(2) TO COLUMN-2
           MOVE VIEW-COLUMN(3) TO COLUMN-3
           MOVE VIEW-COLUMN(4) TO COLUMN-4
           COMPUTE CLIP-X = M1-X * SPOT-X + M3-X * SPOT-Z + M4-X
           COMPUTE CLIP-Y = M1-Y * SPOT-X + M3-Y * SPOT-Z + M4-Y
           COMPUTE CLIP-Z = M1-Z * SPOT-X + M3-Z * SPOT-Z + M4-Z
           COMPUTE CLIP-W = M1-W * SPOT-X + M3-W * SPOT-Z + M4-W
           GOBACK.
