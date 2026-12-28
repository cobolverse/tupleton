       IDENTIFICATION DIVISION.
       PROGRAM-ID. CRAFT.
      *----------------------------------------------------------------
      * The vertex program for every machine, belt, tree and thing on
      * a belt. The GPU CALLs it once for each corner of a shape, for
      * each actor that has that shape: the instance number says which
      * actor. It turns the corner by the actor's quaternion, sizes it
      * and puts it in the world, then on the screen through cob3d's
      * VIEW (or through the sun's, for the shadows). An empty row, or
      * another shape's, folds to nothing. A draw whose SHAPE-NO is 0
      * draws each actor as its own shape: the things on the belts.
      *----------------------------------------------------------------
       DATA DIVISION.
       LOCAL-STORAGE SECTION.
       01 ACTOR-NO                 PIC S9(9) COMP-5.
       01 ACTOR-ROW                PIC S9(9) COMP-5.
       01 ACTOR-COL                PIC S9(9) COMP-5.
       01 THE-SHAPE                PIC S9(9) COMP-5.
      * SHAPE-RANGE 1 is shape 0's, the empty one, so shape n is n + 1.
       01 RANGE-NO                 PIC S9(9) COMP-5.
       01 CORNER-NO                PIC S9(9) COMP-5.
       01 ROW-NO                   PIC S9(9) COMP-5.
       01 COLUMN-NO                PIC S9(9) COMP-5.
       01 WHICH                    PIC S9(9) COMP-5.
       01 CORNER-IN.
          05 IN-X                  COMP-1.
          05 IN-Y                  COMP-1.
          05 IN-Z                  COMP-1.
          05 IN-PAINT              COMP-1.
       01 FACE-IN.
          05 FI-X                  COMP-1.
          05 FI-Y                  COMP-1.
          05 FI-Z                  COMP-1.
          05 FI-SHADE              COMP-1.
       01 PLACE-IN.
          05 AT-X                  COMP-1.
          05 AT-Y                  COMP-1.
          05 AT-Z                  COMP-1.
          05 AT-SIZE               COMP-1.
       01 TURN-IN.
          05 QX                    COMP-1.
          05 QY                    COMP-1.
          05 QZ                    COMP-1.
          05 QW                    COMP-1.
       01 PAINT-IN.
          05 PI-R                  COMP-1.
          05 PI-G                  COMP-1.
          05 PI-B                  COMP-1.
          05 PI-FLASH              COMP-1.
       01 MORE-IN.
          05 MI-SHAPE              COMP-1.
          05 MI-GLOW               COMP-1.
          05 MI-AGE                COMP-1.
          05 MI-OWN                COMP-1.
      * A way, and what turning does to it: v + 2w(q x v) + 2q x(q x v)
       01 WAY.
          05 WX                    COMP-1.
          05 WY                    COMP-1.
          05 WZ                    COMP-1.
       01 ONCE.
          05 CX                    COMP-1.
          05 CY                    COMP-1.
          05 CZ                    COMP-1.
       01 TURNED.
          05 TX                    COMP-1.
          05 TY                    COMP-1.
          05 TZ                    COMP-1.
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
       COPY SHAPES.
       COPY CAST.
       COPY GPU.
       COPY SUNLIGHT.
       01 PLACE.
          05 CLIP-X                COMP-1.
          05 CLIP-Y                COMP-1.
          05 CLIP-Z                COMP-1.
          05 CLIP-W                COMP-1.
       COPY SURFACE.
       COPY HANDED.
       PROCEDURE DIVISION USING VERTEX PLACE SPOT FACING KIT TINT
                                ON-SHAPE SHAPE-FACING CORNERS-OFF.
       FIND-THE-ACTOR.
           COMPUTE ACTOR-NO = FIRST-ACTOR + INSTANCE-NO
           COMPUTE ACTOR-ROW = ACTOR-NO / 1024 + 1
           COMPUTE ACTOR-COL = FUNCTION MOD(ACTOR-NO, 1024) + 1
           MOVE ACTOR-MORE(ACTOR-ROW, ACTOR-COL) TO MORE-IN
           COMPUTE THE-SHAPE = MI-SHAPE + 0.5
           IF THE-SHAPE < 1
               PERFORM FOLD-AWAY
               GOBACK
           END-IF
           COMPUTE RANGE-NO = THE-SHAPE + 1
           IF SHAPE-NO > 0.5
               IF MI-SHAPE < SHAPE-NO - 0.5
                  OR MI-SHAPE > SHAPE-NO + 0.5
                   PERFORM FOLD-AWAY
                   GOBACK
               END-IF
           ELSE
               IF VERTEX-NO >= RANGE-COUNT(RANGE-NO)
                   PERFORM FOLD-AWAY
                   GOBACK
               END-IF
           END-IF
           MOVE ACTOR-PLACE(ACTOR-ROW, ACTOR-COL) TO PLACE-IN
           MOVE ACTOR-TURN(ACTOR-ROW, ACTOR-COL) TO TURN-IN
           MOVE ACTOR-PAINT(ACTOR-ROW, ACTOR-COL) TO PAINT-IN
           PERFORM FIND-THE-CORNER
           PERFORM INTO-THE-WORLD
           PERFORM ONTO-THE-SCREEN
           PERFORM HAND-IT-ON
           GOBACK.

      * Every corner of an empty row at one point outside the view.
       FOLD-AWAY.
           MOVE 2 TO CLIP-X CLIP-Y CLIP-Z
           MOVE 1 TO CLIP-W.

       FIND-THE-CORNER.
           COMPUTE CORNER-NO = RANGE-FIRST(RANGE-NO) + VERTEX-NO
           COMPUTE ROW-NO = CORNER-NO / 1024 + 1
           COMPUTE COLUMN-NO = FUNCTION MOD(CORNER-NO, 1024) + 1
           MOVE CORNER-COLUMN(ROW-NO, COLUMN-NO) TO CORNER-IN
           MOVE FACE-COLUMN(ROW-NO, COLUMN-NO) TO FACE-IN.

      * The corner, then its face's normal, turned by the quaternion.
       INTO-THE-WORLD.
           MOVE IN-X TO WX
           MOVE IN-Y TO WY
           MOVE IN-Z TO WZ
           PERFORM TURN-THE-WAY
           COMPUTE SPOT-X = AT-X + TX * AT-SIZE
           COMPUTE SPOT-Y = AT-Y + TY * AT-SIZE
           COMPUTE SPOT-Z = AT-Z + TZ * AT-SIZE
           MOVE FI-X TO WX
           MOVE FI-Y TO WY
           MOVE FI-Z TO WZ
           PERFORM TURN-THE-WAY
           MOVE TX TO FACING-X
           MOVE TY TO FACING-Y
           MOVE TZ TO FACING-Z.

       TURN-THE-WAY.
           COMPUTE CX = QY * WZ - QZ * WY + QW * WX
           COMPUTE CY = QZ * WX - QX * WZ + QW * WY
           COMPUTE CZ = QX * WY - QY * WX + QW * WZ
           COMPUTE TX = WX + 2 * (QY * CZ - QZ * CY)
           COMPUTE TY = WY + 2 * (QZ * CX - QX * CZ)
           COMPUTE TZ = WZ + 2 * (QX * CY - QY * CX).

      * The camera and its lens, from cob3d's SCENE, in one matrix; or
      * the sun's, when this draw is for the shadows.
       ONTO-THE-SCREEN.
           IF FOR-SUN > 0.5
               MOVE SUN-COLUMN(1) TO COLUMN-1
               MOVE SUN-COLUMN(2) TO COLUMN-2
               MOVE SUN-COLUMN(3) TO COLUMN-3
               MOVE SUN-COLUMN(4) TO COLUMN-4
           ELSE
               MOVE VIEW-COLUMN(1) TO COLUMN-1
               MOVE VIEW-COLUMN(2) TO COLUMN-2
               MOVE VIEW-COLUMN(3) TO COLUMN-3
               MOVE VIEW-COLUMN(4) TO COLUMN-4
           END-IF
           COMPUTE CLIP-X = M1-X * SPOT-X + M2-X * SPOT-Y
                          + M3-X * SPOT-Z + M4-X
           COMPUTE CLIP-Y = M1-Y * SPOT-X + M2-Y * SPOT-Y
                          + M3-Y * SPOT-Z + M4-Y
           COMPUTE CLIP-Z = M1-Z * SPOT-X + M2-Z * SPOT-Y
                          + M3-Z * SPOT-Z + M4-Z
           COMPUTE CLIP-W = M1-W * SPOT-X + M2-W * SPOT-Y
                          + M3-W * SPOT-Z + M4-W.

       HAND-IT-ON.
           MOVE IN-PAINT TO KIT-PAINT
           MOVE PI-FLASH TO KIT-FLASH
           MOVE MI-GLOW TO KIT-GLOW
           MOVE FI-SHADE TO KIT-SHADE
           MOVE PI-R TO TINT-R
           MOVE PI-G TO TINT-G
           MOVE PI-B TO TINT-B
           MOVE MI-OWN TO TINT-OWN
           MOVE IN-X TO ON-X
           MOVE IN-Y TO ON-Y
           MOVE IN-Z TO ON-Z
           MOVE MI-AGE TO ON-AGE
           MOVE FI-X TO SF-X
           MOVE FI-Y TO SF-Y
           MOVE FI-Z TO SF-Z
           COMPUTE WHICH = FUNCTION MOD(VERTEX-NO, 3)
           MOVE 0 TO OFF-A OFF-B OFF-C
           EVALUATE WHICH
               WHEN 0 MOVE 1 TO OFF-A
               WHEN 1 MOVE 1 TO OFF-B
               WHEN OTHER MOVE 1 TO OFF-C
           END-EVALUATE.
