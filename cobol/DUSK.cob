       IDENTIFICATION DIVISION.
       PROGRAM-ID. DUSK.
      *----------------------------------------------------------------
      * The sky over the basin, for each pixel of the screen, behind
      * everything: blue overhead, pale at the horizon, warm round the
      * sun, and the stars when it is night. Most of the time you look
      * down at the works and see little of it.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 SUN-GLARE                COMP-1 VALUE 0.6.
          88 SUN-GLARE-RANGE       VALUE 0 THRU 4.
       LOCAL-STORAGE SECTION.
       01 RX                       COMP-1.
       01 RY                       COMP-1.
       01 RZ                       COMP-1.
       01 MAG                      COMP-1.
       01 UPWARD                       COMP-1.
       01 TOWARD                   COMP-1.
       01 GLARE                    COMP-1.
       01 LUCK                     COMP-1.
       01 MX                       COMP-1.
       01 MY                       COMP-1.
       LINKAGE SECTION.
       COPY LOOK.
       COPY AIR.
       COPY SUNLIGHT.
       01 FRAME.
          05 SCREEN-W              COMP-1.
          05 SCREEN-H              COMP-1.
       01 PIXEL.
          05 PIXEL-X               COMP-1.
          05 PIXEL-Y               COMP-1.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING FRAME PIXEL COLOR-OUT.
       MAIN-LINE.
           COMPUTE MX = (PIXEL-X / SCREEN-W - 0.5) * VIEW-SPREAD
                      * VIEW-ASPECT
           COMPUTE MY = (PIXEL-Y / SCREEN-H - 0.5) * VIEW-SPREAD
           COMPUTE RX = AHEAD-X + SIDE-X * MX + OVER-X * MY
           COMPUTE RY = AHEAD-Y + SIDE-Y * MX + OVER-Y * MY
           COMPUTE RZ = AHEAD-Z + SIDE-Z * MX + OVER-Z * MY
           COMPUTE MAG = FUNCTION SQRT(RX * RX + RY * RY + RZ * RZ)
           COMPUTE RX = RX / MAG
           COMPUTE RY = RY / MAG
           COMPUTE RZ = RZ / MAG
           COMPUTE UPWARD = FUNCTION MAX(0, RY) ** 0.5
           COMPUTE OUT-R = HAZE-R + (SKY-R * 1.6 - HAZE-R) * UPWARD
           COMPUTE OUT-G = HAZE-G + (SKY-G * 1.6 - HAZE-G) * UPWARD
           COMPUTE OUT-B = HAZE-B + (SKY-B * 1.6 - HAZE-B) * UPWARD
           COMPUTE TOWARD = FUNCTION MAX(0, RX * SUN-TOWARD-X
                          + RY * SUN-TOWARD-Y + RZ * SUN-TOWARD-Z)
           COMPUTE GLARE = (TOWARD ** 8 * 0.4 + TOWARD ** 400 * 6)
                         * SUN-GLARE * (1 - NIGHT)
           COMPUTE OUT-R = OUT-R + GLARE * 1.0
           COMPUTE OUT-G = OUT-G + GLARE * 0.8
           COMPUTE OUT-B = OUT-B + GLARE * 0.55
           IF NIGHT > 0 AND RY > 0
               COMPUTE LUCK = FUNCTION SIN(FUNCTION INTEGER(RX * 400)
                     * 12.99 + FUNCTION INTEGER(RY * 400) * 78.23
                     + FUNCTION INTEGER(RZ * 400) * 37.71) * 43758.5
               COMPUTE LUCK = LUCK - FUNCTION INTEGER(LUCK)
               IF LUCK > 0.997 OR LUCK < -0.997
                   COMPUTE OUT-R = OUT-R + NIGHT * 0.8
                   COMPUTE OUT-G = OUT-G + NIGHT * 0.8
                   COMPUTE OUT-B = OUT-B + NIGHT * 0.9
               END-IF
           END-IF
           GOBACK.
