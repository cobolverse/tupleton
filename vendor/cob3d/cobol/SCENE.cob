       IDENTIFICATION DIVISION.
       PROGRAM-ID. SCENE.
      * SCENE runs on the CPU once a frame. It walks the scene graph
      * from the roots down, works out where every node is in the
      * world, moves the camera, and lays it all out for the GPU.
      * The matrices are COBOL tables: a column to each OCCURS.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 N                        PIC S9(4) COMP-5.
       01 UP-NODE                  PIC S9(4) COMP-5.
       01 C                        PIC S9(4) COMP-5.
       01 R                        PIC S9(4) COMP-5.
       01 K                        PIC S9(4) COMP-5.
       01 MATRICES.
          05 NODE-MATRIX OCCURS 64 TIMES.
             10 M-COLUMN OCCURS 4 TIMES.
                15 M-ROW           COMP-2 OCCURS 4 TIMES.
       01 HERE.
          05 H-COLUMN OCCURS 4 TIMES.
             10 H-ROW              COMP-2 OCCURS 4 TIMES.
       01 LOOKING.
          05 V-COLUMN OCCURS 4 TIMES.
             10 V-ROW              COMP-2 OCCURS 4 TIMES.
       01 LENS.
          05 P-COLUMN OCCURS 4 TIMES.
             10 P-ROW              COMP-2 OCCURS 4 TIMES.
       01 SUM-OF                   COMP-2.
       01 QUATERNION.
          05 QX                    COMP-2.
          05 QY                    COMP-2.
          05 QZ                    COMP-2.
          05 QW                    COMP-2.
       01 SWAYED.
          05 SX                    COMP-2.
          05 SY                    COMP-2.
          05 SZ                    COMP-2.
          05 SW                    COMP-2.
       01 ANGLE                    COMP-2.
       01 SINE                     COMP-2.
       01 COSINE                   COMP-2.
       01 EASE                     COMP-2.
       01 FOCAL                    COMP-2.
       01 FLAME                    COMP-2.
       01 SIZE-OF                  COMP-2.
       01 DETERMINANT              COMP-2.
       01 AT-EYE.
          05 AT-X                  COMP-2.
          05 AT-Y                  COMP-2.
          05 AT-Z                  COMP-2.
       01 AHEAD.
          05 AHEAD-X               COMP-2.
          05 AHEAD-Y               COMP-2.
          05 AHEAD-Z               COMP-2.
       01 SIDEWAYS.
          05 SIDE-X                COMP-2.
          05 SIDE-Y                COMP-2.
          05 SIDE-Z                COMP-2.
       01 OVERHEAD.
          05 OVER-X                COMP-2.
          05 OVER-Y                COMP-2.
          05 OVER-Z                COMP-2.
       01 DEGREES                  COMP-2.
       LINKAGE SECTION.
       01 FRAME.
          05 CLOCK                 COMP-2.
          05 SECONDS-STEP          COMP-2.
          05 ASPECT                COMP-2.
       COPY SCENE.
       COPY GPU.
       COPY LIGHTS.
       PROCEDURE DIVISION USING FRAME SCENE WORLD NORMALS-TO VIEW
                                HORIZON LIGHT-PLACES LIGHT-COLORS
                                LIGHTS-ON EYE.
       MAIN-LINE.
           COMPUTE DEGREES = FUNCTION PI / 180
           PERFORM PLACE-NODE VARYING N FROM 1 BY 1
                   UNTIL N > NODE-COUNT
           PERFORM MOVE-CAMERA
           PERFORM PLACE-LIGHT VARYING N FROM 1 BY 1
                   UNTIL N > LIGHT-COUNT
           MOVE LIGHT-COUNT TO LIGHTS-ON
           GOBACK.

      * ------------------------------------------------------------
      * A node: its own matrix, then its parent's times its own.
       PLACE-NODE.
           MOVE TURN-X(N) TO QX
           MOVE TURN-Y(N) TO QY
           MOVE TURN-Z(N) TO QZ
           MOVE TURN-W(N) TO QW
           IF SWAY-DEGREES(N) NOT = 0 AND SWAY-SECONDS(N) > 0
               PERFORM SWAY-NODE
           END-IF
           PERFORM TURN-TO-MATRIX
           MOVE NODE-PARENT(N) TO UP-NODE
           IF UP-NODE = 0
               PERFORM VARYING C FROM 1 BY 1 UNTIL C > 4
                   PERFORM VARYING R FROM 1 BY 1 UNTIL R > 4
                       MOVE H-ROW(C, R) TO M-ROW(N, C, R)
                   END-PERFORM
               END-PERFORM
           ELSE
               PERFORM VARYING C FROM 1 BY 1 UNTIL C > 4
                   PERFORM VARYING R FROM 1 BY 1 UNTIL R > 4
                       MOVE 0 TO SUM-OF
                       PERFORM VARYING K FROM 1 BY 1 UNTIL K > 4
                           COMPUTE SUM-OF = SUM-OF
                                 + M-ROW(UP-NODE, K, R) * H-ROW(C, K)
                       END-PERFORM
                       MOVE SUM-OF TO M-ROW(N, C, R)
                   END-PERFORM
               END-PERFORM
           END-IF
           PERFORM HAND-NODE-TO-GPU.

      * The sway is a turn about the node's own axis, and it is put
      * after the turn the node rests at (a quaternion product).
      * A second, quicker wave on top makes it look like wind.
       SWAY-NODE.
           COMPUTE ANGLE = SWAY-DEGREES(N) * DEGREES
                 * (FUNCTION SIN(2 * FUNCTION PI * CLOCK
                                 / SWAY-SECONDS(N) + SWAY-PHASE(N))
                    + 0.18 * FUNCTION SIN(5.3 * FUNCTION PI * CLOCK
                                 / SWAY-SECONDS(N)))
           COMPUTE SINE = FUNCTION SIN(ANGLE / 2)
           COMPUTE COSINE = FUNCTION COS(ANGLE / 2)
           COMPUTE SX = QW * SWAY-AXIS-X(N) * SINE + QX * COSINE
                      + QY * SWAY-AXIS-Z(N) * SINE
                      - QZ * SWAY-AXIS-Y(N) * SINE
           COMPUTE SY = QW * SWAY-AXIS-Y(N) * SINE
                      - QX * SWAY-AXIS-Z(N) * SINE
                      + QY * COSINE + QZ * SWAY-AXIS-X(N) * SINE
           COMPUTE SZ = QW * SWAY-AXIS-Z(N) * SINE
                      + QX * SWAY-AXIS-Y(N) * SINE
                      - QY * SWAY-AXIS-X(N) * SINE + QZ * COSINE
           COMPUTE SW = QW * COSINE - QX * SWAY-AXIS-X(N) * SINE
                      - QY * SWAY-AXIS-Y(N) * SINE
                      - QZ * SWAY-AXIS-Z(N) * SINE
           MOVE SX TO QX
           MOVE SY TO QY
           MOVE SZ TO QZ
           MOVE SW TO QW.

      * A move, a turn and a size, as one matrix, in HERE.
       TURN-TO-MATRIX.
           COMPUTE H-ROW(1, 1) = (1 - 2 * (QY * QY + QZ * QZ))
                               * SIZE-X(N)
           COMPUTE H-ROW(1, 2) = 2 * (QX * QY + QW * QZ) * SIZE-X(N)
           COMPUTE H-ROW(1, 3) = 2 * (QX * QZ - QW * QY) * SIZE-X(N)
           MOVE 0 TO H-ROW(1, 4)
           COMPUTE H-ROW(2, 1) = 2 * (QX * QY - QW * QZ) * SIZE-Y(N)
           COMPUTE H-ROW(2, 2) = (1 - 2 * (QX * QX + QZ * QZ))
                               * SIZE-Y(N)
           COMPUTE H-ROW(2, 3) = 2 * (QY * QZ + QW * QX) * SIZE-Y(N)
           MOVE 0 TO H-ROW(2, 4)
           COMPUTE H-ROW(3, 1) = 2 * (QX * QZ + QW * QY) * SIZE-Z(N)
           COMPUTE H-ROW(3, 2) = 2 * (QY * QZ - QW * QX) * SIZE-Z(N)
           COMPUTE H-ROW(3, 3) = (1 - 2 * (QX * QX + QY * QY))
                               * SIZE-Z(N)
           MOVE 0 TO H-ROW(3, 4)
           MOVE MOVE-X(N) TO H-ROW(4, 1)
           MOVE MOVE-Y(N) TO H-ROW(4, 2)
           MOVE MOVE-Z(N) TO H-ROW(4, 3)
           MOVE 1 TO H-ROW(4, 4).

      * The GPU gets the matrix, and the matrix for its normals: the
      * columns crossed in pairs, over the determinant. That is the
      * inverse, turned, so a squashed node still lights right.
       HAND-NODE-TO-GPU.
           PERFORM VARYING C FROM 1 BY 1 UNTIL C > 4
               MOVE M-ROW(N, C, 1) TO WORLD-X(N, C)
               MOVE M-ROW(N, C, 2) TO WORLD-Y(N, C)
               MOVE M-ROW(N, C, 3) TO WORLD-Z(N, C)
               MOVE M-ROW(N, C, 4) TO WORLD-W(N, C)
           END-PERFORM
           COMPUTE NORMALS-X(N, 1) = M-ROW(N, 2, 2) * M-ROW(N, 3, 3)
                                   - M-ROW(N, 2, 3) * M-ROW(N, 3, 2)
           COMPUTE NORMALS-Y(N, 1) = M-ROW(N, 2, 3) * M-ROW(N, 3, 1)
                                   - M-ROW(N, 2, 1) * M-ROW(N, 3, 3)
           COMPUTE NORMALS-Z(N, 1) = M-ROW(N, 2, 1) * M-ROW(N, 3, 2)
                                   - M-ROW(N, 2, 2) * M-ROW(N, 3, 1)
           COMPUTE NORMALS-X(N, 2) = M-ROW(N, 3, 2) * M-ROW(N, 1, 3)
                                   - M-ROW(N, 3, 3) * M-ROW(N, 1, 2)
           COMPUTE NORMALS-Y(N, 2) = M-ROW(N, 3, 3) * M-ROW(N, 1, 1)
                                   - M-ROW(N, 3, 1) * M-ROW(N, 1, 3)
           COMPUTE NORMALS-Z(N, 2) = M-ROW(N, 3, 1) * M-ROW(N, 1, 2)
                                   - M-ROW(N, 3, 2) * M-ROW(N, 1, 1)
           COMPUTE NORMALS-X(N, 3) = M-ROW(N, 1, 2) * M-ROW(N, 2, 3)
                                   - M-ROW(N, 1, 3) * M-ROW(N, 2, 2)
           COMPUTE NORMALS-Y(N, 3) = M-ROW(N, 1, 3) * M-ROW(N, 2, 1)
                                   - M-ROW(N, 1, 1) * M-ROW(N, 2, 3)
           COMPUTE NORMALS-Z(N, 3) = M-ROW(N, 1, 1) * M-ROW(N, 2, 2)
                                   - M-ROW(N, 1, 2) * M-ROW(N, 2, 1)
           COMPUTE DETERMINANT = M-ROW(N, 1, 1) * NORMALS-X(N, 1)
                               + M-ROW(N, 1, 2) * NORMALS-Y(N, 1)
                               + M-ROW(N, 1, 3) * NORMALS-Z(N, 1)
           IF DETERMINANT NOT = 0
               PERFORM VARYING C FROM 1 BY 1 UNTIL C > 3
                   COMPUTE NORMALS-X(N, C) = NORMALS-X(N, C)
                                           / DETERMINANT
                   COMPUTE NORMALS-Y(N, C) = NORMALS-Y(N, C)
                                           / DETERMINANT
                   COMPUTE NORMALS-Z(N, C) = NORMALS-Z(N, C)
                                           / DETERMINANT
               END-PERFORM
           END-IF.

      * ------------------------------------------------------------
      * The camera eases toward where the page wants it, circles
      * what it looks at, and looks at it through its lens.
       MOVE-CAMERA.
           COMPUTE WANT-YAW = WANT-YAW + CAMERA-DRIFT * SECONDS-STEP
           IF WANT-PITCH > 80
               MOVE 80 TO WANT-PITCH
           END-IF
           IF WANT-PITCH < -10
               MOVE -10 TO WANT-PITCH
           END-IF
           COMPUTE EASE = 1 - FUNCTION EXP(0 - CAMERA-EASE
                                              * SECONDS-STEP)
           COMPUTE CAMERA-YAW = CAMERA-YAW
                              + (WANT-YAW - CAMERA-YAW) * EASE
           COMPUTE CAMERA-PITCH = CAMERA-PITCH
                                + (WANT-PITCH - CAMERA-PITCH) * EASE
           COMPUTE CAMERA-DISTANCE = CAMERA-DISTANCE
                         + (WANT-DISTANCE - CAMERA-DISTANCE) * EASE
           COMPUTE AT-X = LOOK-X + CAMERA-DISTANCE
                 * FUNCTION COS(CAMERA-PITCH * DEGREES)
                 * FUNCTION SIN(CAMERA-YAW * DEGREES)
           COMPUTE AT-Y = LOOK-Y + CAMERA-DISTANCE
                 * FUNCTION SIN(CAMERA-PITCH * DEGREES)
           COMPUTE AT-Z = LOOK-Z + CAMERA-DISTANCE
                 * FUNCTION COS(CAMERA-PITCH * DEGREES)
                 * FUNCTION COS(CAMERA-YAW * DEGREES)
           MOVE AT-X TO EYE-X
           MOVE AT-Y TO EYE-Y
           MOVE AT-Z TO EYE-Z
      *    Ahead, to the side and overhead, as the eye sees them.
           COMPUTE AHEAD-X = LOOK-X - AT-X
           COMPUTE AHEAD-Y = LOOK-Y - AT-Y
           COMPUTE AHEAD-Z = LOOK-Z - AT-Z
           COMPUTE SIZE-OF = FUNCTION SQRT(AHEAD-X ** 2
                                 + AHEAD-Y ** 2 + AHEAD-Z ** 2)
           COMPUTE AHEAD-X = AHEAD-X / SIZE-OF
           COMPUTE AHEAD-Y = AHEAD-Y / SIZE-OF
           COMPUTE AHEAD-Z = AHEAD-Z / SIZE-OF
           COMPUTE SIDE-X = 0 - AHEAD-Z
           MOVE 0 TO SIDE-Y
           MOVE AHEAD-X TO SIDE-Z
           COMPUTE SIZE-OF = FUNCTION SQRT(SIDE-X ** 2 + SIDE-Z ** 2)
           COMPUTE SIDE-X = SIDE-X / SIZE-OF
           COMPUTE SIDE-Z = SIDE-Z / SIZE-OF
           COMPUTE OVER-X = SIDE-Y * AHEAD-Z - SIDE-Z * AHEAD-Y
           COMPUTE OVER-Y = SIDE-Z * AHEAD-X - SIDE-X * AHEAD-Z
           COMPUTE OVER-Z = SIDE-X * AHEAD-Y - SIDE-Y * AHEAD-X
           INITIALIZE LOOKING LENS
           MOVE SIDE-X TO V-ROW(1, 1)
           MOVE OVER-X TO V-ROW(1, 2)
           COMPUTE V-ROW(1, 3) = 0 - AHEAD-X
           MOVE SIDE-Y TO V-ROW(2, 1)
           MOVE OVER-Y TO V-ROW(2, 2)
           COMPUTE V-ROW(2, 3) = 0 - AHEAD-Y
           MOVE SIDE-Z TO V-ROW(3, 1)
           MOVE OVER-Z TO V-ROW(3, 2)
           COMPUTE V-ROW(3, 3) = 0 - AHEAD-Z
           COMPUTE V-ROW(4, 1) = 0 - (SIDE-X * AT-X + SIDE-Y * AT-Y
                                      + SIDE-Z * AT-Z)
           COMPUTE V-ROW(4, 2) = 0 - (OVER-X * AT-X + OVER-Y * AT-Y
                                      + OVER-Z * AT-Z)
           COMPUTE V-ROW(4, 3) = AHEAD-X * AT-X + AHEAD-Y * AT-Y
                               + AHEAD-Z * AT-Z
           MOVE 1 TO V-ROW(4, 4)
      *    The lens: how wide it sees, and from how near to how far.
           COMPUTE FOCAL = 1 / FUNCTION TAN(CAMERA-FOV * DEGREES / 2)
           COMPUTE P-ROW(1, 1) = FOCAL / ASPECT
           MOVE FOCAL TO P-ROW(2, 2)
           COMPUTE P-ROW(3, 3) = (CAMERA-FAR + CAMERA-NEAR)
                               / (CAMERA-NEAR - CAMERA-FAR)
           MOVE -1 TO P-ROW(3, 4)
           COMPUTE P-ROW(4, 3) = 2 * CAMERA-FAR * CAMERA-NEAR
                               / (CAMERA-NEAR - CAMERA-FAR)
           PERFORM VARYING C FROM 1 BY 1 UNTIL C > 4
               PERFORM VARYING R FROM 1 BY 1 UNTIL R > 4
                   MOVE 0 TO SUM-OF
                   PERFORM VARYING K FROM 1 BY 1 UNTIL K > 4
                       COMPUTE SUM-OF = SUM-OF
                                      + P-ROW(K, R) * V-ROW(C, K)
                   END-PERFORM
                   EVALUATE R
                       WHEN 1 MOVE SUM-OF TO VIEW-X(C)
                       WHEN 2 MOVE SUM-OF TO VIEW-Y(C)
                       WHEN 3 MOVE SUM-OF TO VIEW-Z(C)
                       WHEN OTHER MOVE SUM-OF TO VIEW-W(C)
                   END-EVALUATE
               END-PERFORM
           END-PERFORM
      *    The horizon: a point far ahead, level with the eye.
           COMPUTE SIZE-OF = FUNCTION SQRT(AHEAD-X ** 2 + AHEAD-Z ** 2)
                           + 0.000001
           COMPUTE AT-X = AT-X + AHEAD-X / SIZE-OF * CAMERA-FAR * 0.9
           COMPUTE AT-Z = AT-Z + AHEAD-Z / SIZE-OF * CAMERA-FAR * 0.9
           COMPUTE SUM-OF = VIEW-W(1) * AT-X + VIEW-W(2) * AT-Y
                          + VIEW-W(3) * AT-Z + VIEW-W(4)
           COMPUTE HORIZON-Y = (VIEW-Y(1) * AT-X + VIEW-Y(2) * AT-Y
                             + VIEW-Y(3) * AT-Z + VIEW-Y(4)) / SUM-OF
           MOVE CAMERA-YAW TO SKY-TURN.

      * ------------------------------------------------------------
      * A light: a sun keeps its way; a point light goes where its
      * node goes. A flame wavers by two waves that never line up.
       PLACE-LIGHT.
           COMPUTE FLAME = 1 - LIGHT-FLICKER(N)
                 * (0.5 + 0.3 * FUNCTION SIN(CLOCK * 13.7 + N)
                        + 0.2 * FUNCTION SIN(CLOCK * 31.3 + N * 2))
           IF LIGHT-IS-SUN(N)
               COMPUTE SIZE-OF = FUNCTION SQRT(LIGHT-AT-X(N) ** 2
                         + LIGHT-AT-Y(N) ** 2 + LIGHT-AT-Z(N) ** 2)
               COMPUTE PLACE-X(N) = LIGHT-AT-X(N) / SIZE-OF
               COMPUTE PLACE-Y(N) = LIGHT-AT-Y(N) / SIZE-OF
               COMPUTE PLACE-Z(N) = LIGHT-AT-Z(N) / SIZE-OF
               MOVE 1 TO PLACE-KIND(N)
           ELSE
               MOVE LIGHT-NODE(N) TO UP-NODE
               IF UP-NODE = 0
                   MOVE LIGHT-AT-X(N) TO PLACE-X(N)
                   MOVE LIGHT-AT-Y(N) TO PLACE-Y(N)
                   MOVE LIGHT-AT-Z(N) TO PLACE-Z(N)
               ELSE
                   COMPUTE PLACE-X(N) = M-ROW(UP-NODE, 4, 1)
                       + M-ROW(UP-NODE, 1, 1) * LIGHT-AT-X(N)
                       + M-ROW(UP-NODE, 2, 1) * LIGHT-AT-Y(N)
                       + M-ROW(UP-NODE, 3, 1) * LIGHT-AT-Z(N)
                   COMPUTE PLACE-Y(N) = M-ROW(UP-NODE, 4, 2)
                       + M-ROW(UP-NODE, 1, 2) * LIGHT-AT-X(N)
                       + M-ROW(UP-NODE, 2, 2) * LIGHT-AT-Y(N)
                       + M-ROW(UP-NODE, 3, 2) * LIGHT-AT-Z(N)
                   COMPUTE PLACE-Z(N) = M-ROW(UP-NODE, 4, 3)
                       + M-ROW(UP-NODE, 1, 3) * LIGHT-AT-X(N)
                       + M-ROW(UP-NODE, 2, 3) * LIGHT-AT-Y(N)
                       + M-ROW(UP-NODE, 3, 3) * LIGHT-AT-Z(N)
               END-IF
               MOVE 2 TO PLACE-KIND(N)
           END-IF
           COMPUTE COLOR-R(N) = TINT-R(N) * LIGHT-POWER(N) * FLAME
           COMPUTE COLOR-G(N) = TINT-G(N) * LIGHT-POWER(N) * FLAME
           COMPUTE COLOR-B(N) = TINT-B(N) * LIGHT-POWER(N) * FLAME
           MOVE LIGHT-REACH(N) TO COLOR-REACH(N).
