       IDENTIFICATION DIVISION.
       PROGRAM-ID. MESH.
      * The vertex program for every model. The GPU CALLs it for
      * each corner of the triangles. With FROM-LIST, the corners come
      * in a list of corner numbers, and the GPU keeps what it gave
      * for a corner it has just worked out; without it, three CALLs
      * for each triangle look the triangle up first. Then it finds
      * the node the corner belongs to, and puts the corner in the
      * world and then on the screen.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       COPY RANGE.
       LOCAL-STORAGE SECTION.
       01 TRIANGLE-NO              PIC S9(9) COMP-5.
       01 CORNER-NO                PIC S9(9) COMP-5.
       01 ROW-NO                   PIC S9(9) COMP-5.
       01 COLUMN-NO                PIC S9(9) COMP-5.
       01 NODE-NO                  PIC S9(9) COMP-5.
      * Each corner, and each column of its node's matrices, is one
      * MOVE of a whole row of a table, which the GPU reads in one go.
       01 CORNER-IN.
          05 IN-X                  COMP-1.
          05 IN-Y                  COMP-1.
          05 IN-Z                  COMP-1.
          05 IN-NODE               COMP-1.
       01 NORMAL-IN.
          05 NI-X                  COMP-1.
          05 NI-Y                  COMP-1.
          05 NI-Z                  COMP-1.
       01 TANGENT-IN.
          05 TI-X                  COMP-1.
          05 TI-Y                  COMP-1.
          05 TI-Z                  COMP-1.
          05 TI-W                  COMP-1.
       01 UV-IN.
          05 UI-U                  COMP-1.
          05 UI-V                  COMP-1.
          05 UI-RATE               COMP-1.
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
       01 TURN-1.
          05 N1-X                  COMP-1.
          05 N1-Y                  COMP-1.
          05 N1-Z                  COMP-1.
       01 TURN-2.
          05 N2-X                  COMP-1.
          05 N2-Y                  COMP-1.
          05 N2-Z                  COMP-1.
       01 TURN-3.
          05 N3-X                  COMP-1.
          05 N3-Y                  COMP-1.
          05 N3-Z                  COMP-1.
       LINKAGE SECTION.
       01 VERTEX.
          05 VERTEX-NO             PIC S9(9) COMP-5.
       COPY MESH.
       COPY GPU.
       01 PLACE.
          05 CLIP-X                COMP-1.
          05 CLIP-Y                COMP-1.
          05 CLIP-Z                COMP-1.
          05 CLIP-W                COMP-1.
       COPY SURFACE.
       PROCEDURE DIVISION USING VERTEX PLACE SPOT FACING GRAIN
                                TEXTURE-AT.
       FIND-THE-CORNER.
           IF FROM-LIST = 1
               MOVE VERTEX-NO TO CORNER-NO
           ELSE
               PERFORM LOOK-THE-TRIANGLE-UP
           END-IF
           COMPUTE ROW-NO = CORNER-NO / 1024 + 1
           COMPUTE COLUMN-NO = FUNCTION MOD(CORNER-NO, 1024) + 1
           MOVE POS-COLUMN(ROW-NO, COLUMN-NO) TO CORNER-IN
           COMPUTE NODE-NO = IN-NODE + 0.5
           PERFORM INTO-THE-WORLD
           PERFORM ONTO-THE-SCREEN
           GOBACK.

       LOOK-THE-TRIANGLE-UP.
           COMPUTE TRIANGLE-NO = FIRST-TRIANGLE + VERTEX-NO / 3
           COMPUTE ROW-NO = TRIANGLE-NO / 1024 + 1
           COMPUTE COLUMN-NO = FUNCTION MOD(TRIANGLE-NO, 1024) + 1
           EVALUATE FUNCTION MOD(VERTEX-NO, 3)
               WHEN 0 MOVE CORNER-A(ROW-NO, COLUMN-NO) TO CORNER-NO
               WHEN 1 MOVE CORNER-B(ROW-NO, COLUMN-NO) TO CORNER-NO
               WHEN OTHER
                   MOVE CORNER-C(ROW-NO, COLUMN-NO) TO CORNER-NO
           END-EVALUATE.

      * The node's matrix moves the corner; its normal matrix turns
      * the way it faces; the matrix turns the grain too, and its
      * size spreads the texture over more of the world.
       INTO-THE-WORLD.
           MOVE WORLD-COLUMN(NODE-NO, 1) TO COLUMN-1
           MOVE WORLD-COLUMN(NODE-NO, 2) TO COLUMN-2
           MOVE WORLD-COLUMN(NODE-NO, 3) TO COLUMN-3
           MOVE WORLD-COLUMN(NODE-NO, 4) TO COLUMN-4
           MOVE NORMALS-COLUMN(NODE-NO, 1) TO TURN-1
           MOVE NORMALS-COLUMN(NODE-NO, 2) TO TURN-2
           MOVE NORMALS-COLUMN(NODE-NO, 3) TO TURN-3
           MOVE NRM-COLUMN(ROW-NO, COLUMN-NO) TO NORMAL-IN
           MOVE TAN-COLUMN(ROW-NO, COLUMN-NO) TO TANGENT-IN
           MOVE UV-COLUMN(ROW-NO, COLUMN-NO) TO UV-IN
           COMPUTE SPOT-X = M1-X * IN-X + M2-X * IN-Y + M3-X * IN-Z
                          + M4-X
           COMPUTE SPOT-Y = M1-Y * IN-X + M2-Y * IN-Y + M3-Y * IN-Z
                          + M4-Y
           COMPUTE SPOT-Z = M1-Z * IN-X + M2-Z * IN-Y + M3-Z * IN-Z
                          + M4-Z
           COMPUTE FACING-X = N1-X * NI-X + N2-X * NI-Y + N3-X * NI-Z
           COMPUTE FACING-Y = N1-Y * NI-X + N2-Y * NI-Y + N3-Y * NI-Z
           COMPUTE FACING-Z = N1-Z * NI-X + N2-Z * NI-Y + N3-Z * NI-Z
           COMPUTE GRAIN-X = M1-X * TI-X + M2-X * TI-Y + M3-X * TI-Z
           COMPUTE GRAIN-Y = M1-Y * TI-X + M2-Y * TI-Y + M3-Y * TI-Z
           COMPUTE GRAIN-Z = M1-Z * TI-X + M2-Z * TI-Y + M3-Z * TI-Z
           MOVE TI-W TO GRAIN-W
           MOVE UI-U TO TEX-U
           MOVE UI-V TO TEX-V
           COMPUTE TEX-RATE = UI-RATE / (FUNCTION SQRT(M1-X ** 2
                            + M1-Y ** 2 + M1-Z ** 2) + 0.000001).

      * The camera and its lens, in one matrix, put it on screen.
       ONTO-THE-SCREEN.
           MOVE VIEW-COLUMN(1) TO COLUMN-1
           MOVE VIEW-COLUMN(2) TO COLUMN-2
           MOVE VIEW-COLUMN(3) TO COLUMN-3
           MOVE VIEW-COLUMN(4) TO COLUMN-4
           COMPUTE CLIP-X = M1-X * SPOT-X + M2-X * SPOT-Y
                          + M3-X * SPOT-Z + M4-X
           COMPUTE CLIP-Y = M1-Y * SPOT-X + M2-Y * SPOT-Y
                          + M3-Y * SPOT-Z + M4-Y
           COMPUTE CLIP-Z = M1-Z * SPOT-X + M2-Z * SPOT-Y
                          + M3-Z * SPOT-Z + M4-Z
           COMPUTE CLIP-W = M1-W * SPOT-X + M2-W * SPOT-Y
                          + M3-W * SPOT-Z + M4-W.
