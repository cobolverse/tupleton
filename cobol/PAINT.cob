       IDENTIFICATION DIVISION.
       PROGRAM-ID. PAINT.
      *----------------------------------------------------------------
      * Paints everything that stands in Tupleton: one CALL for each
      * pixel. The paint number from the model says what the surface
      * is made of, the actor's TINT is its colour, and cob3d's
      * LIGHTING lights it, by the sun, the sky and the shadows.
      *
      * A storey of a house is a storey of a heap page. Its eight
      * windows, two to a side, are eight of the page's line pointers,
      * and each window is lit by what PostgreSQL wrote there: the
      * page tells TINT-OWN and ON-AGE, four windows to each, a digit
      * from 0 to 7 each, in eights.
      *   0 a line pointer not used     4 a redirect (a HOT chain)
      *   1 a live tuple                5 a dead line pointer
      *   2 a dead tuple                6 a frozen tuple
      *   3 a tuple this run wrote
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it runs.
       01 EXPOSURE                 COMP-1 VALUE 1.0.
          88 EXPOSURE-RANGE        VALUE 0.2 THRU 4.
       01 WINDOW-POWER             COMP-1 VALUE 2.4.
          88 WINDOW-POWER-RANGE    VALUE 0 THRU 12.
       01 NEW-POWER                COMP-1 VALUE 5.0.
          88 NEW-POWER-RANGE       VALUE 0 THRU 20.
       01 DEAD-EMBER               COMP-1 VALUE 0.35.
          88 DEAD-EMBER-RANGE      VALUE 0 THRU 3.
       01 EDGE-SHINE               COMP-1 VALUE 0.5.
          88 EDGE-SHINE-RANGE      VALUE 0 THRU 2.
       01 RIM-LIGHT                COMP-1 VALUE 0.35.
          88 RIM-LIGHT-RANGE       VALUE 0 THRU 2.
       01 SHADOW-BIAS              COMP-1 VALUE 0.0016.
       01 HAZE-REACH               COMP-1 VALUE 0.0022.
          88 HAZE-REACH-RANGE      VALUE 0 THRU 0.03.
      * How big a window is on its side of a storey, as fractions.
       01 PANE-WIDE                COMP-1 VALUE 0.62.
          88 PANE-WIDE-RANGE       VALUE 0.1 THRU 0.95.
       01 PANE-TALL                COMP-1 VALUE 0.55.
          88 PANE-TALL-RANGE       VALUE 0.1 THRU 0.95.
       LOCAL-STORAGE SECTION.
       COPY SHADING.
       COPY SHADOWWS.
       01 PAINT-NO                 PIC S9(4) COMP-5.
       01 NEAREST-EDGE             COMP-1.
       01 LINE-ACROSS              COMP-1.
       01 CELL                     COMP-1.
       01 CELL-X                   COMP-1.
       01 CELL-Y                   COMP-1.
       01 LUCK                     COMP-1.
       01 FAR-AWAY                 COMP-1.
       01 RIM                      COMP-1.
       01 PULSE                    COMP-1.
       01 TO-EYE-X                 COMP-1.
       01 TO-EYE-Y                 COMP-1.
       01 TO-EYE-Z                 COMP-1.
       01 RADIUS                   COMP-1.
       01 HAZE                     COMP-1.
       01 HARD                     PIC 9 COMP-5.
      * the window: which side, which of its two, where on it
       01 SIDE-NO                  COMP-1.
       01 ACROSS                   COMP-1.
       01 PANE-NO                  COMP-1.
       01 HALF                     COMP-1.
       01 IN-PANE-X                COMP-1.
       01 IN-PANE-Y                COMP-1.
       01 PACKED                   COMP-1.
       01 STATE                    COMP-1.
       01 SHOWN                    COMP-1.
       01 LAMP-R                   COMP-1.
       01 LAMP-G                   COMP-1.
       01 LAMP-B                   COMP-1.
       01 LAMP-POWER               COMP-1.
       LINKAGE SECTION.
       COPY SURFACE.
       COPY HANDED.
       COPY LIGHTS.
       COPY AIR.
       COPY SUNLIGHT.
       COPY SUNPIC.
       01 FRAME.
          05 SCREEN-W              COMP-1.
          05 SCREEN-H              COMP-1.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING SPOT FACING KIT TINT ON-SHAPE
                                SHAPE-FACING CORNERS-OFF COLOR-OUT.
       MAIN-LINE.
           COMPUTE RADIUS = FUNCTION SQRT(FACING-X ** 2
                          + FACING-Y ** 2 + FACING-Z ** 2) + 0.000001
           COMPUTE SN-X = FACING-X / RADIUS
           COMPUTE SN-Y = FACING-Y / RADIUS
           COMPUTE SN-Z = FACING-Z / RADIUS
           COMPUTE PAINT-NO = KIT-PAINT + 0.5
           MOVE 0 TO GLOW-R GLOW-G GLOW-B
           MOVE 1 TO HARD
           COMPUTE OCCLUSION = KIT-SHADE * (0.75 + 0.25 * SN-Y)
           COMPUTE OCCLUSION = OCCLUSION * (0.6 + 0.4
                             * FUNCTION MIN(1, SPOT-Y * 2 + 0.25))
           COMPUTE PULSE = 0.75 + 0.25 * FUNCTION SIN(CLOCK * 5
                         + KIT-GLOW * 1.7)
           COMPUTE LUCK = FUNCTION SIN(ON-X * 12.9898 + ON-Y * 78.233
                        + ON-Z * 37.719) * 43758.5453
           COMPUTE LUCK = LUCK - FUNCTION INTEGER(LUCK)
           IF LUCK < 0
               ADD 1 TO LUCK
           END-IF
           EVALUATE PAINT-NO
               WHEN 1 PERFORM ENAMEL
               WHEN 2 PERFORM DARK-STEEL
               WHEN 3 PERFORM GLASS
               WHEN 4 PERFORM A-LAMP
               WHEN 5 PERFORM BARE-STEEL
               WHEN 6 PERFORM STOREY
               WHEN 7 PERFORM ROOF
               WHEN 8 PERFORM CREAM
               WHEN 9 PERFORM STONE
               WHEN 10 PERFORM BARK
               WHEN 11 PERFORM LEAVES
               WHEN 12 PERFORM SLEEPERS
               WHEN 13 PERFORM COPPER
               WHEN 14 PERFORM BRICK
               WHEN 15 PERFORM CLOCK-FACE
               WHEN 16 PERFORM PLINTH
               WHEN OTHER PERFORM CREAM
           END-EVALUATE
           IF HARD = 1
               PERFORM CATCH-THE-EDGES
           END-IF
      *    Chosen, or under the pointer: lit up.
           COMPUTE GLOW-R = GLOW-R + KIT-FLASH * (0.25 + TINT-R * 0.2)
           COMPUTE GLOW-G = GLOW-G + KIT-FLASH * (0.3 + TINT-G * 0.2)
           COMPUTE GLOW-B = GLOW-B + KIT-FLASH * (0.35 + TINT-B * 0.2)
           PERFORM FIND-THE-SHADOW
           PERFORM LIGHT-THE-SURFACE
           PERFORM LIGHT-THE-RIM
           PERFORM INTO-THE-HAZE
           MOVE SHADE-R TO OUT-R
           MOVE SHADE-G TO OUT-G
           MOVE SHADE-B TO OUT-B
           GOBACK.

      * Enamel in the actor's colour: the wagons of the WAL train.
       ENAMEL.
           COMPUTE CELL = 0.82 + 0.18 * FUNCTION MIN(1, ON-Y * 3)
           COMPUTE ALBEDO-R = TINT-R * 0.8 * CELL
           COMPUTE ALBEDO-G = TINT-G * 0.8 * CELL
           COMPUTE ALBEDO-B = TINT-B * 0.8 * CELL
           MOVE 0.1 TO METALNESS
           COMPUTE ROUGHNESS = 0.34 + LUCK * 0.08.

       DARK-STEEL.
           MOVE 0.07 TO ALBEDO-R
           MOVE 0.075 TO ALBEDO-G
           MOVE 0.085 TO ALBEDO-B
           MOVE 0.8 TO METALNESS
           COMPUTE ROUGHNESS = 0.42 + LUCK * 0.1.

       GLASS.
           MOVE 0.02 TO ALBEDO-R
           MOVE 0.026 TO ALBEDO-G
           MOVE 0.03 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.05 TO ROUGHNESS
           COMPUTE GLOW-R = 0.9 * (0.1 + NIGHT * 0.6) * KIT-GLOW
           COMPUTE GLOW-G = 0.7 * (0.1 + NIGHT * 0.6) * KIT-GLOW
           COMPUTE GLOW-B = 0.5 * (0.1 + NIGHT * 0.6) * KIT-GLOW.

      * A lamp in the actor's colour, as bright as KIT-GLOW says: the
      * lamps of the ledger tower, one to a transaction.
       A-LAMP.
           COMPUTE ALBEDO-R = TINT-R * 0.3
           COMPUTE ALBEDO-G = TINT-G * 0.3
           COMPUTE ALBEDO-B = TINT-B * 0.3
           MOVE 0 TO METALNESS
           MOVE 0.3 TO ROUGHNESS
           MOVE 0 TO HARD
           COMPUTE GLOW-R = TINT-R * KIT-GLOW * WINDOW-POWER
           COMPUTE GLOW-G = TINT-G * KIT-GLOW * WINDOW-POWER
           COMPUTE GLOW-B = TINT-B * KIT-GLOW * WINDOW-POWER.

       BARE-STEEL.
           MOVE 0.6 TO ALBEDO-R
           MOVE 0.62 TO ALBEDO-G
           MOVE 0.66 TO ALBEDO-B
           MOVE 1 TO METALNESS
           COMPUTE ROUGHNESS = 0.28 + LUCK * 0.1.

      * A storey of a house: plaster in the street's colour, and on
      * each of its four sides two windows. The shape is a box 0.8
      * wide and 0.34 tall, so ON-X and ON-Z run -0.4 to 0.4 and ON-Y
      * 0 to 0.34; the side is the way the face looks.
       STOREY.
           COMPUTE CELL = 0.88 + LUCK * 0.08
           COMPUTE ALBEDO-R = TINT-R * CELL
           COMPUTE ALBEDO-G = TINT-G * CELL
           COMPUTE ALBEDO-B = TINT-B * CELL
           MOVE 0 TO METALNESS
           MOVE 0.8 TO ROUGHNESS
      *    a band of trim along the floor line
           IF ON-Y < 0.025
               COMPUTE ALBEDO-R = ALBEDO-R * 0.55
               COMPUTE ALBEDO-G = ALBEDO-G * 0.55
               COMPUTE ALBEDO-B = ALBEDO-B * 0.55
           END-IF
           IF FUNCTION ABS(SF-Y) < 0.5
               PERFORM FIND-THE-PANE
               IF IN-PANE-X >= 0 AND IN-PANE-Y >= 0
                   PERFORM READ-THE-STATE
                   PERFORM LIGHT-THE-PANE
               END-IF
           END-IF.

      * Which side (0 front, toward +z, then +x, -z, -x), which half
      * of it, and where on the pane the pixel is, from 0 to 1, or -1
      * if it is wall.
       FIND-THE-PANE.
           IF FUNCTION ABS(SF-Z) > FUNCTION ABS(SF-X)
               IF SF-Z > 0
                   MOVE 0 TO SIDE-NO
                   COMPUTE ACROSS = ON-X + 0.4
               ELSE
                   MOVE 2 TO SIDE-NO
                   COMPUTE ACROSS = 0.4 - ON-X
               END-IF
           ELSE
               IF SF-X > 0
                   MOVE 1 TO SIDE-NO
                   COMPUTE ACROSS = 0.4 - ON-Z
               ELSE
                   MOVE 3 TO SIDE-NO
                   COMPUTE ACROSS = ON-Z + 0.4
               END-IF
           END-IF
      *    two halves of 0.4 each
           COMPUTE HALF = FUNCTION INTEGER(ACROSS / 0.4)
           IF HALF > 1
               MOVE 1 TO HALF
           END-IF
           IF HALF < 0
               MOVE 0 TO HALF
           END-IF
           COMPUTE CELL-X = (ACROSS - HALF * 0.4) / 0.4
           COMPUTE CELL-Y = (ON-Y - 0.04) / 0.28
           COMPUTE IN-PANE-X = (CELL-X - (1 - PANE-WIDE) / 2)
                             / PANE-WIDE
           COMPUTE IN-PANE-Y = (CELL-Y - (1 - PANE-TALL) / 2)
                             / PANE-TALL
           IF IN-PANE-X < 0 OR IN-PANE-X > 1
              OR IN-PANE-Y < 0 OR IN-PANE-Y > 1
               MOVE -1 TO IN-PANE-X
           END-IF
           COMPUTE PANE-NO = SIDE-NO * 2 + HALF.

      * Windows 0 to 3 are in ON-AGE, 4 to 7 in TINT-OWN, each a digit
      * in eights. Both arrive as whole numbers, give or take what the
      * GPU's interpolation adds, so round first.
       READ-THE-STATE.
           IF PANE-NO < 3.5
               COMPUTE PACKED = FUNCTION INTEGER(ON-AGE + 0.5)
           ELSE
               COMPUTE PACKED = FUNCTION INTEGER(TINT-OWN + 0.5)
               COMPUTE PANE-NO = PANE-NO - 4
           END-IF
           EVALUATE TRUE
               WHEN PANE-NO < 0.5
                   CONTINUE
               WHEN PANE-NO < 1.5
                   COMPUTE PACKED = PACKED / 8
               WHEN PANE-NO < 2.5
                   COMPUTE PACKED = PACKED / 64
               WHEN OTHER
                   COMPUTE PACKED = PACKED / 512
           END-EVALUATE
           COMPUTE STATE = FUNCTION MOD(FUNCTION INTEGER(PACKED), 8).

      * The pane: dark glass, and behind it the light of the tuple.
       LIGHT-THE-PANE.
           MOVE 0.03 TO ALBEDO-R
           MOVE 0.035 TO ALBEDO-G
           MOVE 0.045 TO ALBEDO-B
           MOVE 0.1 TO ROUGHNESS
           MOVE 0 TO HARD
           MOVE 0 TO LAMP-R LAMP-G LAMP-B LAMP-POWER
           EVALUATE TRUE
               WHEN STATE < 0.5
                   CONTINUE
               WHEN STATE < 1.5
                   MOVE 1.0 TO LAMP-R
                   MOVE 0.66 TO LAMP-G
                   MOVE 0.32 TO LAMP-B
                   MOVE WINDOW-POWER TO LAMP-POWER
               WHEN STATE < 2.5
      *            a dead tuple: the curtains drawn, an ember behind
                   MOVE 0.9 TO LAMP-R
                   MOVE 0.12 TO LAMP-G
                   MOVE 0.08 TO LAMP-B
                   MOVE DEAD-EMBER TO LAMP-POWER
                   COMPUTE CELL = IN-PANE-X * 9
                   COMPUTE CELL = CELL - FUNCTION INTEGER(CELL)
                   IF CELL < 0.5
                       COMPUTE LAMP-POWER = LAMP-POWER * 0.35
                   END-IF
               WHEN STATE < 3.5
                   MOVE 1.0 TO LAMP-R
                   MOVE 0.95 TO LAMP-G
                   MOVE 0.78 TO LAMP-B
                   COMPUTE LAMP-POWER = NEW-POWER * PULSE
               WHEN STATE < 4.5
                   MOVE 0.3 TO LAMP-R
                   MOVE 0.85 TO LAMP-G
                   MOVE 0.8 TO LAMP-B
                   COMPUTE LAMP-POWER = WINDOW-POWER * 0.5
               WHEN STATE < 5.5
      *            a dead line pointer: bricked up
                   COMPUTE ALBEDO-R = TINT-R * 0.45
                   COMPUTE ALBEDO-G = TINT-G * 0.45
                   COMPUTE ALBEDO-B = TINT-B * 0.45
                   MOVE 0.9 TO ROUGHNESS
               WHEN OTHER
                   MOVE 0.62 TO LAMP-R
                   MOVE 0.8 TO LAMP-G
                   MOVE 1.0 TO LAMP-B
                   COMPUTE LAMP-POWER = WINDOW-POWER * 0.7
           END-EVALUATE
      *    brighter toward the middle of the pane, and more at night
           COMPUTE SHOWN = (1 - 0.6 * ((IN-PANE-X - 0.5) ** 2
                         + (IN-PANE-Y - 0.6) ** 2))
                         * (0.35 + NIGHT * 0.65) * LAMP-POWER
           COMPUTE GLOW-R = LAMP-R * SHOWN
           COMPUTE GLOW-G = LAMP-G * SHOWN
           COMPUTE GLOW-B = LAMP-B * SHOWN
      *    the glazing bars
           IF FUNCTION ABS(IN-PANE-X - 0.5) < 0.04
              OR FUNCTION ABS(IN-PANE-Y - 0.55) < 0.04
               COMPUTE ALBEDO-R = TINT-R * 0.4
               COMPUTE ALBEDO-G = TINT-G * 0.4
               COMPUTE ALBEDO-B = TINT-B * 0.4
               COMPUTE GLOW-R = GLOW-R * 0.2
               COMPUTE GLOW-G = GLOW-G * 0.2
               COMPUTE GLOW-B = GLOW-B * 0.2
               MOVE 0.7 TO ROUGHNESS
           END-IF.

      * Tar and gravel. A page the visibility map says is all visible
      * has a green lamp on its roof (KIT-GLOW).
       ROOF.
           COMPUTE CELL = 0.8 + LUCK * 0.3
           COMPUTE ALBEDO-R = 0.09 * CELL
           COMPUTE ALBEDO-G = 0.085 * CELL
           COMPUTE ALBEDO-B = 0.08 * CELL
           MOVE 0 TO METALNESS
           MOVE 0.9 TO ROUGHNESS
           IF SN-Y > 0.5 AND KIT-GLOW > 0.5
               COMPUTE RADIUS = ON-X * ON-X + ON-Z * ON-Z
               IF RADIUS < 0.006
                   MOVE 0 TO HARD
                   COMPUTE GLOW-R = 0.3 * PULSE
                   COMPUTE GLOW-G = 2.2 * PULSE
                   COMPUTE GLOW-B = 0.9 * PULSE
               END-IF
           END-IF.

       CREAM.
           MOVE 0.8 TO ALBEDO-R
           MOVE 0.74 TO ALBEDO-G
           MOVE 0.6 TO ALBEDO-B
           MOVE 0.05 TO METALNESS
           COMPUTE ROUGHNESS = 0.4 + LUCK * 0.1.

       STONE.
           COMPUTE CELL-Y = ON-Y / 0.2
           COMPUTE CELL = CELL-Y - FUNCTION INTEGER(CELL-Y)
           COMPUTE LUCK = FUNCTION SIN(FUNCTION INTEGER(CELL-Y) * 5.3
                        + (ON-X + ON-Z) * 3.1)
           COMPUTE ALBEDO-R = (0.5 + LUCK * 0.04) * TINT-R
           COMPUTE ALBEDO-G = (0.48 + LUCK * 0.04) * TINT-G
           COMPUTE ALBEDO-B = (0.44 + LUCK * 0.04) * TINT-B
           MOVE 0 TO METALNESS
           MOVE 0.85 TO ROUGHNESS
           IF CELL < 0.06
               COMPUTE ALBEDO-R = ALBEDO-R * 0.6
               COMPUTE ALBEDO-G = ALBEDO-G * 0.6
               COMPUTE ALBEDO-B = ALBEDO-B * 0.6
           END-IF.

       BARK.
           COMPUTE CELL = (ON-X + ON-Z) * 30 + ON-Y * 4
           COMPUTE CELL = CELL - FUNCTION INTEGER(CELL)
           COMPUTE ALBEDO-R = 0.2 + CELL * 0.05
           COMPUTE ALBEDO-G = 0.13 + CELL * 0.03
           MOVE 0.08 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.9 TO ROUGHNESS.

      * The canopy of an index: one ball of leaves to a leaf page, in
      * a colour that says how full the page is (TINT).
       LEAVES.
           COMPUTE CELL = 0.7 + LUCK * 0.45
           COMPUTE ALBEDO-R = TINT-R * CELL
           COMPUTE ALBEDO-G = TINT-G * CELL
           COMPUTE ALBEDO-B = TINT-B * CELL
           MOVE 0 TO METALNESS
           COMPUTE ROUGHNESS = 0.7 + LUCK * 0.2
           MOVE 0 TO HARD
           COMPUTE GLOW-R = TINT-R * KIT-GLOW * 0.6
           COMPUTE GLOW-G = TINT-G * KIT-GLOW * 0.6
           COMPUTE GLOW-B = TINT-B * KIT-GLOW * 0.6.

       SLEEPERS.
           COMPUTE ALBEDO-R = 0.2 + LUCK * 0.04
           COMPUTE ALBEDO-G = 0.14 + LUCK * 0.03
           MOVE 0.09 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.95 TO ROUGHNESS.

       COPPER.
           MOVE 0.32 TO ALBEDO-R
           MOVE 0.55 TO ALBEDO-G
           MOVE 0.45 TO ALBEDO-B
           MOVE 0.6 TO METALNESS
           COMPUTE ROUGHNESS = 0.45 + LUCK * 0.1.

       BRICK.
           COMPUTE CELL-Y = ON-Y / 0.09
           COMPUTE CELL = CELL-Y - FUNCTION INTEGER(CELL-Y)
           COMPUTE CELL-X = (ON-X + ON-Z) / 0.2
                          + FUNCTION INTEGER(CELL-Y) * 0.5
           COMPUTE CELL-X = CELL-X - FUNCTION INTEGER(CELL-X)
           IF CELL-X < 0
               ADD 1 TO CELL-X
           END-IF
           COMPUTE ALBEDO-R = (0.44 + LUCK * 0.05) * TINT-R
           COMPUTE ALBEDO-G = (0.2 + LUCK * 0.03) * TINT-G
           COMPUTE ALBEDO-B = 0.11 * TINT-B
           MOVE 0 TO METALNESS
           MOVE 0.85 TO ROUGHNESS
           IF CELL < 0.12 OR CELL-X < 0.07
               MOVE 0.3 TO ALBEDO-R
               MOVE 0.28 TO ALBEDO-G
               MOVE 0.26 TO ALBEDO-B
           END-IF.

      * The checkpoint clock: a white face, twelve marks, and one hand
      * that points at the minute of the last checkpoint (KIT-GLOW,
      * 0 to 60), lit from behind at night. The face is the shape's
      * front, x across and y up, its middle at y = 0.5.
       CLOCK-FACE.
           MOVE 0.85 TO ALBEDO-R
           MOVE 0.83 TO ALBEDO-G
           MOVE 0.76 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.5 TO ROUGHNESS
           MOVE 0 TO HARD
           COMPUTE CELL-X = ON-X
           COMPUTE CELL-Y = ON-Y - 0.5
           COMPUTE RADIUS = FUNCTION SQRT(CELL-X * CELL-X
                          + CELL-Y * CELL-Y) + 0.0001
      *    the hand: the way the minute says, clockwise from twelve
           COMPUTE CELL = KIT-GLOW / 60 * 6.2831853
           COMPUTE LINE-ACROSS = (CELL-X * FUNCTION SIN(CELL)
                               + CELL-Y * FUNCTION COS(CELL)) / RADIUS
           IF LINE-ACROSS > 0.985 AND RADIUS < 0.36
               MOVE 0.05 TO ALBEDO-R ALBEDO-G ALBEDO-B
           END-IF
      *    twelve marks round the rim
           COMPUTE CELL = (FUNCTION ATAN(CELL-Y / (CELL-X + 0.00001))
                        + 1.5707963) * 12 / 3.14159265
           COMPUTE CELL = CELL - FUNCTION INTEGER(CELL)
           IF RADIUS > 0.36 AND RADIUS < 0.42 AND CELL < 0.12
               MOVE 0.05 TO ALBEDO-R ALBEDO-G ALBEDO-B
           END-IF
           COMPUTE GLOW-R = ALBEDO-R * NIGHT * 0.8
           COMPUTE GLOW-G = ALBEDO-G * NIGHT * 0.75
           COMPUTE GLOW-B = ALBEDO-B * NIGHT * 0.6.

      * Dressed stone in the actor's colour, a little lighter.
       PLINTH.
           COMPUTE CELL = 0.9 + LUCK * 0.12
           COMPUTE ALBEDO-R = (0.3 + TINT-R * 0.4) * CELL
           COMPUTE ALBEDO-G = (0.3 + TINT-G * 0.4) * CELL
           COMPUTE ALBEDO-B = (0.3 + TINT-B * 0.4) * CELL
           MOVE 0 TO METALNESS
           MOVE 0.8 TO ROUGHNESS.

      * Near an edge of its face a surface catches more light, as a
      * real edge is never sharp: lighter, and smoother.
       CATCH-THE-EDGES.
           COMPUTE NEAREST-EDGE = FUNCTION MIN(OFF-A,
                                  FUNCTION MIN(OFF-B, OFF-C))
           IF NEAREST-EDGE < 0.05
               COMPUTE LINE-ACROSS = (1 - NEAREST-EDGE / 0.05)
                                   * EDGE-SHINE
               COMPUTE ALBEDO-R = ALBEDO-R * (1 + LINE-ACROSS * 0.5)
               COMPUTE ALBEDO-G = ALBEDO-G * (1 + LINE-ACROSS * 0.5)
               COMPUTE ALBEDO-B = ALBEDO-B * (1 + LINE-ACROSS * 0.5)
               COMPUTE ROUGHNESS = ROUGHNESS
                                 * (1 - LINE-ACROSS * 0.4)
           END-IF.

      * The edge of a thing seen side on, lit in the colour of the sky.
       LIGHT-THE-RIM.
           COMPUTE TO-EYE-X = EYE-X - SPOT-X
           COMPUTE TO-EYE-Y = EYE-Y - SPOT-Y
           COMPUTE TO-EYE-Z = EYE-Z - SPOT-Z
           COMPUTE FAR-AWAY = FUNCTION SQRT(TO-EYE-X ** 2
                            + TO-EYE-Y ** 2 + TO-EYE-Z ** 2) + 0.0001
           COMPUTE RIM = 1 - FUNCTION MAX(0, (SN-X * TO-EYE-X
                       + SN-Y * TO-EYE-Y + SN-Z * TO-EYE-Z)
                       / FAR-AWAY)
           COMPUTE RIM = RIM ** 3 * RIM-LIGHT * OCCLUSION
           COMPUTE SHADE-R = SHADE-R + RIM-R * RIM
           COMPUTE SHADE-G = SHADE-G + RIM-G * RIM
           COMPUTE SHADE-B = SHADE-B + RIM-B * RIM.

      * Far off, the air between: the haze over the harbour.
       INTO-THE-HAZE.
           COMPUTE HAZE = 1 - FUNCTION EXP(0 - FAR-AWAY * HAZE-REACH)
           COMPUTE SHADE-R = SHADE-R + (HAZE-R - SHADE-R) * HAZE
           COMPUTE SHADE-G = SHADE-G + (HAZE-G - SHADE-G) * HAZE
           COMPUTE SHADE-B = SHADE-B + (HAZE-B - SHADE-B) * HAZE.

      * The sun, the first light, reaches as much as SHADOW says.
       TAKE-THIS-LIGHT.
           MOVE LIGHT-COLOR(LIGHT-NO) TO THIS-COLOR
           IF LIGHT-NO = 1
               COMPUTE LC-R = LC-R * SUN-LIT
               COMPUTE LC-G = LC-G * SUN-LIT
               COMPUTE LC-B = LC-B * SUN-LIT
           END-IF.

       COPY SHADOW.
       COPY LIGHTING REPLACING ==PERFORM DEVELOP-THE-FILM== BY
                               ==CONTINUE==
                               ==MOVE LIGHT-COLOR(LIGHT-NO) TO
                               THIS-COLOR== BY
                               ==PERFORM TAKE-THIS-LIGHT==.
