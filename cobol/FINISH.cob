       IDENTIFICATION DIVISION.
       PROGRAM-ID. FINISH.
      *----------------------------------------------------------------
      * The film, for each pixel of the screen: the picture, its glow
      * near and far added back, the light rolled off as film does
      * (ACES), the colours of a lens apart at the corners, the
      * corners darker, and a little grain. Then what the moment
      * feels: a white flash when the mainframe boots, a red edge when
      * the works run short of power, and the dark the works open from.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays.
       01 GLOW-STRENGTH            COMP-1 VALUE 0.36.
          88 GLOW-STRENGTH-RANGE   VALUE 0 THRU 3.
       01 WIDE-GLOW                COMP-1 VALUE 0.32.
          88 WIDE-GLOW-RANGE       VALUE 0 THRU 3.
       01 VIGNETTE                 COMP-1 VALUE 0.4.
          88 VIGNETTE-RANGE        VALUE 0 THRU 1.
       01 GRAIN-AMOUNT             COMP-1 VALUE 0.025.
          88 GRAIN-AMOUNT-RANGE    VALUE 0 THRU 0.2.
       01 FRINGE                   COMP-1 VALUE 0.5.
          88 FRINGE-RANGE          VALUE 0 THRU 10.
       01 SCAN-LINES               COMP-1 VALUE 0.
          88 SCAN-LINES-RANGE      VALUE 0 THRU 0.5.
       LOCAL-STORAGE SECTION.
       01 COL-NO                   PIC S9(9) COMP-5.
       01 ROW-NO                   PIC S9(9) COMP-5.
       01 G-COL                    PIC S9(9) COMP-5.
       01 G-ROW                    PIC S9(9) COMP-5.
       01 SHIFT                    PIC S9(9) COMP-5.
       01 GX                       COMP-1.
       01 GY                       COMP-1.
       01 FX                       COMP-1.
       01 FY                       COMP-1.
       01 MID-X                    COMP-1.
       01 MID-Y                    COMP-1.
       01 FAR-OUT                  COMP-1.
       01 LUCK                     COMP-1.
       01 GREY                     COMP-1.
       01 EDGE                     COMP-1.
       01 C-R                      COMP-1.
       01 C-G                      COMP-1.
       01 C-B                      COMP-1.
       LINKAGE SECTION.
       01 FRAME.
          05 SCREEN-W              COMP-1.
          05 SCREEN-H              COMP-1.
       01 FEELING.
          05 CLOCK                 COMP-1.
          05 HURT                  COMP-1.
          05 FLASH                 COMP-1.
          05 FADE                  COMP-1.
       01 PLATE.
          05 PLATE-ROW OCCURS 4096 TIMES.
             10 PLATE-DOT OCCURS 4096 TIMES.
                15 PLATE-R         COMP-1.
                15 PLATE-G         COMP-1.
                15 PLATE-B         COMP-1.
       01 GLOW-C.
          05 GLOW-ROW OCCURS 1024 TIMES.
             10 GLOW-DOT OCCURS 1024 TIMES.
                15 GLOW-R          COMP-1.
                15 GLOW-G          COMP-1.
                15 GLOW-B          COMP-1.
       01 GLOW-F.
          05 WIDE-ROW OCCURS 256 TIMES.
             10 WIDE-DOT OCCURS 256 TIMES.
                15 WIDE-R          COMP-1.
                15 WIDE-G          COMP-1.
                15 WIDE-B          COMP-1.
       01 PIXEL.
          05 PIXEL-X               COMP-1.
          05 PIXEL-Y               COMP-1.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING FRAME FEELING PIXEL COLOR-OUT.
       MAIN-LINE.
           COMPUTE COL-NO = FUNCTION INTEGER(PIXEL-X) + 1
           COMPUTE ROW-NO = FUNCTION INTEGER(PIXEL-Y) + 1
           COMPUTE MID-X = PIXEL-X / SCREEN-W * 2 - 1
           COMPUTE MID-Y = PIXEL-Y / SCREEN-H * 2 - 1
           COMPUTE FAR-OUT = MID-X * MID-X + MID-Y * MID-Y
           COMPUTE SHIFT = FUNCTION INTEGER(FAR-OUT * FRINGE
                         * SCREEN-H / 720 + 0.5)
           IF MID-X < 0
               COMPUTE SHIFT = 0 - SHIFT
           END-IF
           MOVE PLATE-G(ROW-NO, COL-NO) TO C-G
           COMPUTE G-COL = FUNCTION MIN(COL-NO + SHIFT, SCREEN-W)
           COMPUTE G-COL = FUNCTION MAX(G-COL, 1)
           MOVE PLATE-R(ROW-NO, G-COL) TO C-R
           COMPUTE G-COL = FUNCTION MIN(COL-NO - SHIFT, SCREEN-W)
           COMPUTE G-COL = FUNCTION MAX(G-COL, 1)
           MOVE PLATE-B(ROW-NO, G-COL) TO C-B
           PERFORM ADD-THE-GLOW
           PERFORM ADD-THE-WIDE-GLOW
           PERFORM FEEL-IT
           PERFORM DEVELOP
           GOBACK.

      * The glow is a quarter (and a sixteenth) of the size: blend the
      * four pixels round this one.
       ADD-THE-GLOW.
           COMPUTE GX = PIXEL-X / 4 - 0.5
           COMPUTE GY = PIXEL-Y / 4 - 0.5
           COMPUTE G-COL = FUNCTION INTEGER(GX)
           COMPUTE G-ROW = FUNCTION INTEGER(GY)
           COMPUTE FX = GX - G-COL
           COMPUTE FY = GY - G-ROW
           COMPUTE G-COL = FUNCTION MAX(G-COL, 0) + 1
           COMPUTE G-ROW = FUNCTION MAX(G-ROW, 0) + 1
           COMPUTE C-R = C-R + GLOW-STRENGTH * (
               (GLOW-R(G-ROW, G-COL) * (1 - FX)
                + GLOW-R(G-ROW, G-COL + 1) * FX) * (1 - FY)
             + (GLOW-R(G-ROW + 1, G-COL) * (1 - FX)
                + GLOW-R(G-ROW + 1, G-COL + 1) * FX) * FY)
           COMPUTE C-G = C-G + GLOW-STRENGTH * (
               (GLOW-G(G-ROW, G-COL) * (1 - FX)
                + GLOW-G(G-ROW, G-COL + 1) * FX) * (1 - FY)
             + (GLOW-G(G-ROW + 1, G-COL) * (1 - FX)
                + GLOW-G(G-ROW + 1, G-COL + 1) * FX) * FY)
           COMPUTE C-B = C-B + GLOW-STRENGTH * (
               (GLOW-B(G-ROW, G-COL) * (1 - FX)
                + GLOW-B(G-ROW, G-COL + 1) * FX) * (1 - FY)
             + (GLOW-B(G-ROW + 1, G-COL) * (1 - FX)
                + GLOW-B(G-ROW + 1, G-COL + 1) * FX) * FY).

       ADD-THE-WIDE-GLOW.
           COMPUTE GX = PIXEL-X / 16 - 0.5
           COMPUTE GY = PIXEL-Y / 16 - 0.5
           COMPUTE G-COL = FUNCTION INTEGER(GX)
           COMPUTE G-ROW = FUNCTION INTEGER(GY)
           COMPUTE FX = GX - G-COL
           COMPUTE FY = GY - G-ROW
           COMPUTE G-COL = FUNCTION MAX(G-COL, 0) + 1
           COMPUTE G-ROW = FUNCTION MAX(G-ROW, 0) + 1
           COMPUTE C-R = C-R + WIDE-GLOW * (
               (WIDE-R(G-ROW, G-COL) * (1 - FX)
                + WIDE-R(G-ROW, G-COL + 1) * FX) * (1 - FY)
             + (WIDE-R(G-ROW + 1, G-COL) * (1 - FX)
                + WIDE-R(G-ROW + 1, G-COL + 1) * FX) * FY)
           COMPUTE C-G = C-G + WIDE-GLOW * (
               (WIDE-G(G-ROW, G-COL) * (1 - FX)
                + WIDE-G(G-ROW, G-COL + 1) * FX) * (1 - FY)
             + (WIDE-G(G-ROW + 1, G-COL) * (1 - FX)
                + WIDE-G(G-ROW + 1, G-COL + 1) * FX) * FY)
           COMPUTE C-B = C-B + WIDE-GLOW * (
               (WIDE-B(G-ROW, G-COL) * (1 - FX)
                + WIDE-B(G-ROW, G-COL + 1) * FX) * (1 - FY)
             + (WIDE-B(G-ROW + 1, G-COL) * (1 - FX)
                + WIDE-B(G-ROW + 1, G-COL + 1) * FX) * FY).

      * Under fire: red creeps in from the edges. A flash: white.
       FEEL-IT.
           COMPUTE EDGE = FUNCTION MIN(1, FAR-OUT * 0.6) ** 1.5
                        * HURT
           COMPUTE C-R = C-R + EDGE * 1.6
           COMPUTE C-G = C-G * (1 - EDGE * 0.6)
           COMPUTE C-B = C-B * (1 - EDGE * 0.6)
           COMPUTE C-R = C-R + FLASH * 2
           COMPUTE C-G = C-G + FLASH * 1.9
           COMPUTE C-B = C-B + FLASH * 1.7.

       DEVELOP.
           COMPUTE C-R = FUNCTION MAX(C-R, 0)
           COMPUTE C-G = FUNCTION MAX(C-G, 0)
           COMPUTE C-B = FUNCTION MAX(C-B, 0)
           COMPUTE C-R = C-R * (2.51 * C-R + 0.03)
                 / (C-R * (2.43 * C-R + 0.59) + 0.14)
           COMPUTE C-G = C-G * (2.51 * C-G + 0.03)
                 / (C-G * (2.43 * C-G + 0.59) + 0.14)
           COMPUTE C-B = C-B * (2.51 * C-B + 0.03)
                 / (C-B * (2.43 * C-B + 0.59) + 0.14)
           COMPUTE EDGE = (1 - VIGNETTE * FAR-OUT * 0.5) * FADE
           COMPUTE LUCK = FUNCTION SIN(PIXEL-X * 12.9898
                 + PIXEL-Y * 78.233 + FUNCTION MOD(CLOCK, 7) * 37.719)
                 * 43758.5453
           COMPUTE LUCK = (LUCK - FUNCTION INTEGER(LUCK) - 0.5)
                        * GRAIN-AMOUNT
           COMPUTE GREY = 1 - SCAN-LINES * (0.5 + 0.5 * FUNCTION SIN(
                          PIXEL-Y * 3.14159))
           COMPUTE OUT-R = FUNCTION MAX(0, FUNCTION MIN(C-R, 1)
                         ** 0.4545 * EDGE * GREY + LUCK)
           COMPUTE OUT-G = FUNCTION MAX(0, FUNCTION MIN(C-G, 1)
                         ** 0.4545 * EDGE * GREY + LUCK)
           COMPUTE OUT-B = FUNCTION MAX(0, FUNCTION MIN(C-B, 1)
                         ** 0.4545 * EDGE * GREY + LUCK).
