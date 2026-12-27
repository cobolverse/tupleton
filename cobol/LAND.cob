       IDENTIFICATION DIVISION.
       PROGRAM-ID. LAND.
      *----------------------------------------------------------------
      * The ground under Tupleton, one CALL for each pixel of it: the
      * lots the houses stand on, paved in stone, a lot to a page of
      * a table; the streets between the districts; the rail bed of
      * the WAL line; the harbour; and grass in the park between.
      * The town is 96 tiles square, from -48 to 48 on x and z.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 GRASS-R                  COMP-1 VALUE 0.2.
       01 GRASS-G                  COMP-1 VALUE 0.27.
       01 GRASS-B                  COMP-1 VALUE 0.12.
       01 WAVES                    COMP-1 VALUE 1.
          88 WAVES-RANGE           VALUE 0 THRU 3.
       01 LOT-LINES                COMP-1 VALUE 1.
          88 LOT-LINES-RANGE       VALUE 0 THRU 2.
       01 SHADOW-BIAS              COMP-1 VALUE 0.0016.
       01 HAZE-REACH               COMP-1 VALUE 0.0022.
          88 HAZE-REACH-RANGE      VALUE 0 THRU 0.03.
       01 EXPOSURE                 COMP-1 VALUE 1.0.
       LOCAL-STORAGE SECTION.
       COPY SHADING.
       COPY SHADOWWS.
       COPY NOISEWS.
       01 TX                       COMP-1.
       01 TZ                       COMP-1.
       01 FX                       COMP-1.
       01 FZ                       COMP-1.
       01 COL-NO                   PIC S9(9) COMP-5.
       01 ROW-NO                   PIC S9(9) COMP-5.
       01 W-LOT                    COMP-1.
       01 W-STREET                 COMP-1.
       01 W-WATER                  COMP-1.
       01 W-RAIL                   COMP-1.
       01 FINE                     COMP-1.
       01 BROAD                    COMP-1.
       01 LUCK                     COMP-1.
       01 AMOUNT                   COMP-1.
       01 LINE-AT                  COMP-1.
       01 INSIDE                   PIC 9 COMP-5.
       01 FAR-AWAY                 COMP-1.
       01 HAZE                     COMP-1.
       01 MARK                     COMP-1.
       LINKAGE SECTION.
       COPY SURFACE.
       COPY LIGHTS.
       COPY AIR.
       COPY SUNLIGHT.
       COPY SUNPIC.
       COPY TILES.
       01 FRAME.
          05 SCREEN-W              COMP-1.
          05 SCREEN-H              COMP-1.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING SPOT FACING COLOR-OUT.
       MAIN-LINE.
           MOVE 0 TO SN-X SN-Z
           MOVE 1 TO SN-Y
           MOVE 0 TO GLOW-R GLOW-G GLOW-B
           MOVE 1 TO OCCLUSION
           COMPUTE TX = SPOT-X + 48
           COMPUTE TZ = SPOT-Z + 48
           MOVE 0 TO INSIDE W-LOT W-STREET W-RAIL
           MOVE 1 TO W-WATER
           IF TX >= 0 AND TX < 96 AND TZ >= 0 AND TZ < 96
               MOVE 1 TO INSIDE
               PERFORM READ-THE-MAP
           END-IF
           PERFORM GROW-THE-GRASS
           IF W-STREET > 0.5
               PERFORM PAVE-THE-STREET
           END-IF
           IF W-LOT > 0
               PERFORM PAVE-THE-LOT
           END-IF
           IF W-RAIL > 0.5
               PERFORM LAY-THE-BALLAST
           END-IF
           IF W-WATER > 0.5
               PERFORM FILL-THE-HARBOUR
           END-IF
           PERFORM FIND-THE-SHADOW
           PERFORM LIGHT-THE-SURFACE
           PERFORM INTO-THE-HAZE
           MOVE SHADE-R TO OUT-R
           MOVE SHADE-G TO OUT-G
           MOVE SHADE-B TO OUT-B
           GOBACK.

      * The tile under the pixel: no blending, a town has edges.
       READ-THE-MAP.
           COMPUTE COL-NO = FUNCTION INTEGER(TX) + 1
           COMPUTE ROW-NO = FUNCTION INTEGER(TZ) + 1
           COMPUTE COL-NO = FUNCTION MAX(1, FUNCTION MIN(96, COL-NO))
           COMPUTE ROW-NO = FUNCTION MAX(1, FUNCTION MIN(96, ROW-NO))
           MOVE MAP-LOT(ROW-NO, COL-NO) TO W-LOT
           MOVE MAP-STREET(ROW-NO, COL-NO) TO W-STREET
           MOVE MAP-WATER(ROW-NO, COL-NO) TO W-WATER
           MOVE MAP-RAIL(ROW-NO, COL-NO) TO W-RAIL
           COMPUTE FX = TX - FUNCTION INTEGER(TX)
           COMPUTE FZ = TZ - FUNCTION INTEGER(TZ).

       GROW-THE-GRASS.
           MOVE 0 TO NOISE-SEED
           COMPUTE NOISE-X = TX * 0.08
           MOVE 0.5 TO NOISE-Y
           COMPUTE NOISE-Z = TZ * 0.08
           PERFORM NOISE-AT
           MOVE NOISE TO BROAD
           COMPUTE NOISE-X = TX * 1.3
           MOVE 3.5 TO NOISE-Y
           COMPUTE NOISE-Z = TZ * 1.3
           PERFORM NOISE-AT
           MOVE NOISE TO FINE
           COMPUTE LUCK = FUNCTION SIN(TX * 127.1 + TZ * 311.7)
                        * 43758.5453
           COMPUTE LUCK = LUCK - FUNCTION INTEGER(LUCK)
           IF LUCK < 0
               ADD 1 TO LUCK
           END-IF
           COMPUTE AMOUNT = 0.75 + FINE * 0.35 + BROAD * 0.2
           COMPUTE ALBEDO-R = GRASS-R * AMOUNT
           COMPUTE ALBEDO-G = GRASS-G * AMOUNT
           COMPUTE ALBEDO-B = GRASS-B * AMOUNT
           MOVE 0 TO METALNESS
           COMPUTE ROUGHNESS = 0.92 - LUCK * 0.05
           COMPUTE OCCLUSION = 0.85 + FINE * 0.15.

      * Setts in rows across the street, and a kerb at each edge.
       PAVE-THE-STREET.
           COMPUTE MARK = TX * 4 + FUNCTION INTEGER(TZ * 4) * 0.5
           COMPUTE MARK = MARK - FUNCTION INTEGER(MARK)
           COMPUTE AMOUNT = 0.85 + FINE * 0.2 + LUCK * 0.06
           COMPUTE ALBEDO-R = 0.16 * AMOUNT
           COMPUTE ALBEDO-G = 0.155 * AMOUNT
           COMPUTE ALBEDO-B = 0.15 * AMOUNT
           MOVE 0.75 TO ROUGHNESS
           IF MARK < 0.08
               COMPUTE ALBEDO-R = ALBEDO-R * 0.6
               COMPUTE ALBEDO-G = ALBEDO-G * 0.6
               COMPUTE ALBEDO-B = ALBEDO-B * 0.6
           END-IF
      *    after rain: the setts are wet where the noise is low
           IF BROAD < 0.35
               COMPUTE ROUGHNESS = 0.2 + BROAD
           END-IF.

      * A lot: pale stone, darker the fuller its page (W-LOT runs from
      * just over 0, empty, to 1, full), with a line round each lot.
       PAVE-THE-LOT.
           COMPUTE AMOUNT = 0.9 + FINE * 0.12 + LUCK * 0.05
                          - W-LOT * 0.25
           COMPUTE ALBEDO-R = 0.46 * AMOUNT
           COMPUTE ALBEDO-G = 0.43 * AMOUNT
           COMPUTE ALBEDO-B = 0.38 * AMOUNT
           MOVE 0.8 TO ROUGHNESS
           COMPUTE LINE-AT = FUNCTION MIN(FUNCTION MIN(FX, 1 - FX),
                             FUNCTION MIN(FZ, 1 - FZ))
           IF LINE-AT < 0.04
               COMPUTE AMOUNT = (1 - LINE-AT / 0.04) * LOT-LINES
                              * 0.35
               COMPUTE ALBEDO-R = ALBEDO-R * (1 - AMOUNT)
               COMPUTE ALBEDO-G = ALBEDO-G * (1 - AMOUNT)
               COMPUTE ALBEDO-B = ALBEDO-B * (1 - AMOUNT)
           END-IF
           IF FUNCTION INTEGER(TX) = HOVER-X
              AND FUNCTION INTEGER(TZ) = HOVER-Z
               COMPUTE GLOW-R = GLOW-R + 0.12 * GRID-SHOW
               COMPUTE GLOW-G = GLOW-G + 0.2 * GRID-SHOW
               COMPUTE GLOW-B = GLOW-B + 0.24 * GRID-SHOW
           END-IF.

       LAY-THE-BALLAST.
           COMPUTE AMOUNT = 0.7 + LUCK * 0.5
           COMPUTE ALBEDO-R = 0.24 * AMOUNT
           COMPUTE ALBEDO-G = 0.22 * AMOUNT
           COMPUTE ALBEDO-B = 0.2 * AMOUNT
           MOVE 0.95 TO ROUGHNESS.

      * The harbour: dark water that moves, and smooth, so the sky and
      * the windows shine in it.
       FILL-THE-HARBOUR.
           MOVE 2 TO NOISE-SEED
           COMPUTE NOISE-X = TX * 0.35 + CLOCK * 0.12
           COMPUTE NOISE-Y = CLOCK * 0.05
           COMPUTE NOISE-Z = TZ * 0.35 - CLOCK * 0.07
           PERFORM NOISE-AT
           COMPUTE SN-X = (NOISE - 0.5) * 0.18 * WAVES
           COMPUTE SN-Z = (FINE - 0.5) * 0.12 * WAVES
           MOVE 1 TO SN-Y
           COMPUTE AMOUNT = FUNCTION SQRT(SN-X * SN-X + 1
                          + SN-Z * SN-Z)
           COMPUTE SN-X = SN-X / AMOUNT
           COMPUTE SN-Y = SN-Y / AMOUNT
           COMPUTE SN-Z = SN-Z / AMOUNT
           MOVE 0.015 TO ALBEDO-R
           MOVE 0.04 TO ALBEDO-G
           MOVE 0.055 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.08 TO ROUGHNESS
           MOVE 1 TO OCCLUSION.

       INTO-THE-HAZE.
           COMPUTE FAR-AWAY = FUNCTION SQRT((EYE-X - SPOT-X) ** 2
                            + (EYE-Y - SPOT-Y) ** 2
                            + (EYE-Z - SPOT-Z) ** 2)
           COMPUTE HAZE = 1 - FUNCTION EXP(0 - FAR-AWAY * HAZE-REACH)
           COMPUTE SHADE-R = SHADE-R + (HAZE-R - SHADE-R) * HAZE
           COMPUTE SHADE-G = SHADE-G + (HAZE-G - SHADE-G) * HAZE
           COMPUTE SHADE-B = SHADE-B + (HAZE-B - SHADE-B) * HAZE.

       TAKE-THIS-LIGHT.
           MOVE LIGHT-COLOR(LIGHT-NO) TO THIS-COLOR
           IF LIGHT-NO = 1
               COMPUTE LC-R = LC-R * SUN-LIT
               COMPUTE LC-G = LC-G * SUN-LIT
               COMPUTE LC-B = LC-B * SUN-LIT
           END-IF.

       COPY NOISE.
       COPY SHADOW.
       COPY LIGHTING REPLACING ==PERFORM DEVELOP-THE-FILM== BY
                               ==CONTINUE==
                               ==MOVE LIGHT-COLOR(LIGHT-NO) TO
                               THIS-COLOR== BY
                               ==PERFORM TAKE-THIS-LIGHT==.
