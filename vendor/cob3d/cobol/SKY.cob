       IDENTIFICATION DIVISION.
       PROGRAM-ID. SKY.
      * The sky behind everything: dusk going to night, with a haze
      * on the horizon and stars that turn with the camera. Its
      * colours are as the screen shows them, so no film is needed.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       COPY AMBIENT.
       01 ZENITH-R                 COMP-1 VALUE 0.015.
       01 ZENITH-G                 COMP-1 VALUE 0.02.
       01 ZENITH-B                 COMP-1 VALUE 0.06.
       01 STAR-COUNT               COMP-1 VALUE 0.004.
          88 STAR-COUNT-RANGE      VALUE 0 THRU 0.02.
       LOCAL-STORAGE SECTION.
       01 UP-THE-SKY               COMP-1.
       01 HIGH                     COMP-1.
       01 CELL-X                   COMP-1.
       01 CELL-Y                   COMP-1.
       01 CELL-SIZE                COMP-1.
       01 LUCK                     COMP-1.
       01 STAR                     COMP-1.
       01 OFF-X                    COMP-1.
       01 OFF-Y                    COMP-1.
       LINKAGE SECTION.
       01 FRAME.
          05 SCREEN-W              COMP-1.
          05 SCREEN-H              COMP-1.
          05 CLOCK                 COMP-1.
       01 PIXEL.
          05 PIXEL-X               COMP-1.
          05 PIXEL-Y               COMP-1.
       COPY GPU.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING FRAME PIXEL COLOR-OUT.
       PAINT-THE-SKY.
           COMPUTE UP-THE-SKY = PIXEL-Y / SCREEN-H * 2 - 1 - HORIZON-Y
           COMPUTE HIGH = FUNCTION MAX(0, FUNCTION MIN(1,
                          UP-THE-SKY * 0.9))
           COMPUTE HIGH = HIGH ** 0.6
           COMPUTE OUT-R = HAZE-R + (ZENITH-R - HAZE-R) * HIGH
           COMPUTE OUT-G = HAZE-G + (ZENITH-G - HAZE-G) * HIGH
           COMPUTE OUT-B = HAZE-B + (ZENITH-B - HAZE-B) * HIGH
           IF UP-THE-SKY > 0.15
               PERFORM PUT-IN-A-STAR
           END-IF
           GOBACK.

      * The sky is cut into cells, and a few cells have a star. A
      * cell's luck is a hash of where it is; a star twinkles.
       PUT-IN-A-STAR.
           COMPUTE CELL-SIZE = FUNCTION MAX(2, SCREEN-H / 260)
           COMPUTE OFF-X = PIXEL-X / CELL-SIZE + SKY-TURN * 4
           COMPUTE OFF-Y = (UP-THE-SKY + 1) * SCREEN-H / CELL-SIZE
           COMPUTE CELL-X = FUNCTION INTEGER(OFF-X)
           COMPUTE CELL-Y = FUNCTION INTEGER(OFF-Y)
           COMPUTE LUCK = FUNCTION SIN(FUNCTION MOD(CELL-X, 997)
                          * 12.9898 + CELL-Y * 78.233) * 43758.5453
           COMPUTE LUCK = LUCK - FUNCTION INTEGER(LUCK)
           IF LUCK < STAR-COUNT
               COMPUTE OFF-X = OFF-X - CELL-X - 0.5
               COMPUTE OFF-Y = OFF-Y - CELL-Y - 0.5
               COMPUTE STAR = FUNCTION MAX(0, 1 - (OFF-X * OFF-X
                            + OFF-Y * OFF-Y) * 8)
                   * (0.6 + 0.4 * FUNCTION SIN(CLOCK * 2.3
                                               + LUCK * 6000))
                   * FUNCTION MIN(1, (UP-THE-SKY - 0.15) * 3)
               COMPUTE OUT-R = OUT-R + STAR * 0.8
               COMPUTE OUT-G = OUT-G + STAR * 0.85
               COMPUTE OUT-B = OUT-B + STAR
           END-IF.
