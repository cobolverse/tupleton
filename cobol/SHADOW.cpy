      * SHADOW: how much of the sun reaches SPOT, from 0 to 1. Each
      * pixel of the SUN picture holds how near the sun the nearest
      * thing in the way is there, in two parts (DEPTH.cob writes it).
      * Four of them round the spot, each held to how near the sun the
      * spot itself is, blended: a soft edge. COPY it at the end of the
      * PROCEDURE DIVISION, with SHADOWWS in LOCAL-STORAGE, the SUN
      * picture and SUNLIGHT in LINKAGE, and FRAME (SCREEN-W, -H).
       FIND-THE-SHADOW.
           MOVE 1 TO SUN-LIT
           IF SHADOWS-ON < 0.5
               EXIT PARAGRAPH
           END-IF
           COMPUTE SH-U = SV-X(1) * SPOT-X + SV-X(2) * SPOT-Y
                        + SV-X(3) * SPOT-Z + SV-X(4)
           COMPUTE SH-V = SV-Y(1) * SPOT-X + SV-Y(2) * SPOT-Y
                        + SV-Y(3) * SPOT-Z + SV-Y(4)
           IF SH-U < -0.99 OR SH-U > 0.99 OR SH-V < -0.99
              OR SH-V > 0.99
               EXIT PARAGRAPH
           END-IF
           COMPUTE SH-OWN = ((SPOT-X - SUN-AT-X) * SUN-TOWARD-X
                  + (SPOT-Y - SUN-AT-Y) * SUN-TOWARD-Y
                  + (SPOT-Z - SUN-AT-Z) * SUN-TOWARD-Z + 64) / 128
           COMPUTE SH-X = (SH-U * 0.5 + 0.5) * SCREEN-W * SUN-SCALE
                        - 0.5
           COMPUTE SH-Y = (SH-V * 0.5 + 0.5) * SCREEN-H * SUN-SCALE
                        - 0.5
           COMPUTE SH-COL = FUNCTION INTEGER(SH-X)
           COMPUTE SH-ROW = FUNCTION INTEGER(SH-Y)
           COMPUTE SH-FX = SH-X - SH-COL
           COMPUTE SH-FY = SH-Y - SH-ROW
           COMPUTE SH-COL = FUNCTION MAX(1, FUNCTION MIN(SH-COL + 1,
                    SCREEN-W * SUN-SCALE - 1))
           COMPUTE SH-ROW = FUNCTION MAX(1, FUNCTION MIN(SH-ROW + 1,
                    SCREEN-H * SUN-SCALE - 1))
           MOVE SUN-D(SH-ROW, SH-COL) TO SH-A
           MOVE SUN-E(SH-ROW, SH-COL) TO SH-B
           PERFORM ONE-TAP
           MOVE SH-TAP TO SH-1
           MOVE SUN-D(SH-ROW, SH-COL + 1) TO SH-A
           MOVE SUN-E(SH-ROW, SH-COL + 1) TO SH-B
           PERFORM ONE-TAP
           MOVE SH-TAP TO SH-2
           MOVE SUN-D(SH-ROW + 1, SH-COL) TO SH-A
           MOVE SUN-E(SH-ROW + 1, SH-COL) TO SH-B
           PERFORM ONE-TAP
           MOVE SH-TAP TO SH-3
           MOVE SUN-D(SH-ROW + 1, SH-COL + 1) TO SH-A
           MOVE SUN-E(SH-ROW + 1, SH-COL + 1) TO SH-B
           PERFORM ONE-TAP
           COMPUTE SUN-LIT = (SH-1 * (1 - SH-FX) + SH-2 * SH-FX)
                           * (1 - SH-FY)
                           + (SH-3 * (1 - SH-FX) + SH-TAP * SH-FX)
                           * SH-FY.

      * One pixel of the SUN picture: 1 if nothing nearer the sun is
      * in the way there, 0 if something is.
       ONE-TAP.
           MOVE 1 TO SH-TAP
           IF SH-A > 0
               COMPUTE SH-NEAR = (SH-A * 255 + SH-B) / 255
               IF SH-NEAR > SH-OWN + SHADOW-BIAS
                   MOVE 0 TO SH-TAP
               END-IF
           END-IF.
