       IDENTIFICATION DIVISION.
       PROGRAM-ID. FLARE.
      *----------------------------------------------------------------
      * The light of one glow, for each pixel of its square: added to
      * what is behind it. A kind says what shape the light takes.
      *   1 a soft spark          2 a line of light
      *   3 a ring that grows     4 a twinkle, a cross
      *   5 a ball of light       6 a flame
      *   7 a thin ring that stays 8 a lane, which can run dashed
      *   9 a beam, all its length 10 a pool of light, soft and wide
      *  11 a hot point in a halo 12 a puff of steam
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 BRIGHTNESS               COMP-1 VALUE 1.
          88 BRIGHTNESS-RANGE      VALUE 0 THRU 4.
       LOCAL-STORAGE SECTION.
       01 KIND-NO                  PIC S9(4) COMP-5.
       01 FAR-OUT                  COMP-1.
       01 LIGHT                    COMP-1.
       01 CORE                     COMP-1.
       01 ALONG                    COMP-1.
       01 WHITE                    COMP-1.
       01 U-POWER                  COMP-1.
       LINKAGE SECTION.
       COPY SPARKLE.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
          05 OUT-A                 COMP-1.
       PROCEDURE DIVISION USING QUAD INK MANNER COLOR-OUT.
       MAIN-LINE.
           COMPUTE KIND-NO = MANNER-KIND + 0.5
           COMPUTE FAR-OUT = QUAD-U * QUAD-U + QUAD-V * QUAD-V
           MOVE 0 TO WHITE
           EVALUATE KIND-NO
               WHEN 2 PERFORM A-SHOT
               WHEN 3 PERFORM A-RING
               WHEN 4 PERFORM A-TWINKLE
               WHEN 5 PERFORM A-BALL
               WHEN 6 PERFORM A-FLAME
               WHEN 7 PERFORM A-HALO
               WHEN 8 PERFORM A-LANE
               WHEN 9 PERFORM A-BEAM
               WHEN 10 PERFORM A-CLOUD
               WHEN 11 PERFORM A-STAR
               WHEN 12 PERFORM A-PUFF
               WHEN OTHER PERFORM A-SPARK
           END-EVALUATE
           COMPUTE LIGHT = LIGHT * INK-POWER * BRIGHTNESS
           COMPUTE OUT-R = (INK-R + (1 - INK-R) * WHITE) * LIGHT
           COMPUTE OUT-G = (INK-G + (1 - INK-G) * WHITE) * LIGHT
           COMPUTE OUT-B = (INK-B + (1 - INK-B) * WHITE) * LIGHT
           MOVE 1 TO OUT-A
           GOBACK.

       A-SPARK.
           COMPUTE LIGHT = FUNCTION MAX(0, 1 - FAR-OUT)
           COMPUTE LIGHT = LIGHT * LIGHT * (1 - MANNER-LIFE * 0.5)
           COMPUTE WHITE = FUNCTION MAX(0, 1 - FAR-OUT * 5)
                         * (1 - MANNER-LIFE).

      * Bright along its middle, white at its heart, fading at its tail.
       A-SHOT.
           COMPUTE ALONG = 1 - QUAD-U * QUAD-U
           COMPUTE CORE = FUNCTION EXP(0 - QUAD-V * QUAD-V * 7)
           COMPUTE LIGHT = CORE * ALONG * (0.3 + 0.7 * (QUAD-U + 1)
                         / 2)
           COMPUTE WHITE = FUNCTION EXP(0 - QUAD-V * QUAD-V * 30)
                         * ALONG.

      * A ring that grows as the glow ages, and thins as it goes.
       A-RING.
           COMPUTE FAR-OUT = FUNCTION SQRT(FAR-OUT)
           COMPUTE ALONG = FAR-OUT - (0.25 + MANNER-LIFE * 0.7)
           COMPUTE LIGHT = FUNCTION EXP(0 - ALONG * ALONG * 140)
                         * FUNCTION MAX(0, 1 - MANNER-LIFE) ** 1.5
           MOVE 0.3 TO WHITE.

       A-TWINKLE.
           COMPUTE LIGHT = FUNCTION EXP(0 - FUNCTION ABS(QUAD-U) * 9
                         - QUAD-V * QUAD-V * 140)
                         + FUNCTION EXP(0 - FUNCTION ABS(QUAD-V) * 9
                         - QUAD-U * QUAD-U * 140)
                         + FUNCTION MAX(0, 1 - FAR-OUT * 3) ** 2
           COMPUTE WHITE = FUNCTION MAX(0, 1 - FAR-OUT * 8).

       A-BALL.
           COMPUTE LIGHT = FUNCTION EXP(0 - FAR-OUT * 6) * 0.7
                         + FUNCTION MAX(0, 1 - FAR-OUT * 5) ** 2 * 1.6
           COMPUTE WHITE = FUNCTION MAX(0, 1 - FAR-OUT * 14) * 0.7.

      * Engine fire: hottest at the nozzle (u = -1), blue then gone.
       A-FLAME.
           COMPUTE ALONG = (QUAD-U + 1) / 2
           COMPUTE CORE = FUNCTION EXP(0 - QUAD-V * QUAD-V * 6
                        * (1 + ALONG * 3))
           COMPUTE LIGHT = CORE * (1 - ALONG) ** 1.6
           COMPUTE WHITE = CORE * FUNCTION MAX(0, 0.4 - ALONG) * 2.

      * A ring round something chosen, or a house's world. Its own
      * number makes it breathe.
       A-HALO.
           COMPUTE FAR-OUT = FUNCTION SQRT(FAR-OUT)
           COMPUTE ALONG = FAR-OUT - 0.8
           COMPUTE LIGHT = FUNCTION EXP(0 - ALONG * ALONG * 900)
                         + FUNCTION EXP(0 - ALONG * ALONG * 60) * 0.25
           COMPUTE LIGHT = LIGHT * (0.8 + 0.2 * FUNCTION SIN(
                           MANNER-OWN * 6.283 + MANNER-LIFE * 6.283))
           MOVE 0.15 TO WHITE.

      * A lane: soft across, even along. With a life, it runs in
      * dashes that move, to show a route.
       A-LANE.
           COMPUTE CORE = FUNCTION EXP(0 - QUAD-V * QUAD-V * 5)
           COMPUTE U-POWER = QUAD-U * QUAD-U
           COMPUTE U-POWER = U-POWER * U-POWER
           COMPUTE ALONG = 1 - U-POWER * U-POWER
           COMPUTE LIGHT = CORE * ALONG
           IF MANNER-OWN > 0
               COMPUTE ALONG = (QUAD-U + 1) * MANNER-LONG * 0.18
                             - MANNER-LIFE
               COMPUTE ALONG = ALONG - FUNCTION INTEGER(ALONG)
               IF ALONG > 0.55
                   COMPUTE LIGHT = LIGHT * 0.15
               END-IF
           END-IF
           COMPUTE WHITE = FUNCTION EXP(0 - QUAD-V * QUAD-V * 40)
                         * 0.3.

      * A beam from a gun to its target, bright all along.
       A-BEAM.
           COMPUTE U-POWER = QUAD-U * QUAD-U
           COMPUTE U-POWER = U-POWER * U-POWER
           COMPUTE U-POWER = U-POWER * U-POWER
           COMPUTE ALONG = 1 - U-POWER * U-POWER
           COMPUTE CORE = FUNCTION EXP(0 - QUAD-V * QUAD-V * 9)
           COMPUTE LIGHT = CORE * ALONG * (1 - MANNER-LIFE)
           COMPUTE WHITE = FUNCTION EXP(0 - QUAD-V * QUAD-V * 60)
                         * ALONG.

      * Dust: wide, soft, and never white.
       A-CLOUD.
           COMPUTE LIGHT = FUNCTION EXP(0 - FAR-OUT * 3.2)
                         * FUNCTION MAX(0, 1 - FAR-OUT)
           MOVE 0 TO WHITE.

      * A star in the galaxy: a white-hot point in a halo of its own
      * colour, and two faint spikes.
       A-STAR.
           COMPUTE LIGHT = FUNCTION EXP(0 - FAR-OUT * 60) * 3
                         + FUNCTION EXP(0 - FAR-OUT * 7) * 0.45
                         + (FUNCTION EXP(0 - FUNCTION ABS(QUAD-U) * 14
                         - QUAD-V * QUAD-V * 900)
                         + FUNCTION EXP(0 - FUNCTION ABS(QUAD-V) * 14
                         - QUAD-U * QUAD-U * 900)) * 0.6
           COMPUTE LIGHT = LIGHT * FUNCTION MAX(0, 1 - FAR-OUT)
           COMPUTE WHITE = FUNCTION EXP(0 - FAR-OUT * 90).

      * Steam: soft, white, thinning as it rises and ages.
       A-PUFF.
           COMPUTE LIGHT = FUNCTION EXP(0 - FAR-OUT * 2.5)
                         * FUNCTION MAX(0, 1 - FAR-OUT)
                         * FUNCTION MAX(0, 1 - MANNER-LIFE)
           MOVE 0.6 TO WHITE.
