       IDENTIFICATION DIVISION.
       PROGRAM-ID. BLUR.
      *----------------------------------------------------------------
      * One way of a blur: thirteen pixels in a row, weighted by a bell.
      * It runs four times: across and then down, at a quarter of the
      * picture's size and at a sixteenth. WAY, which the page writes
      * for each run, says which picture it reads, and which way.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 SPREAD-OUT               COMP-1 VALUE 1.7.
          88 SPREAD-OUT-RANGE      VALUE 0.2 THRU 4.
       LOCAL-STORAGE SECTION.
       01 COL-NO                   PIC S9(9) COMP-5.
       01 ROW-NO                   PIC S9(9) COMP-5.
       01 TAP                      PIC S9(9) COMP-5.
       01 AT-COL                   PIC S9(9) COMP-5.
       01 AT-ROW                   PIC S9(9) COMP-5.
       01 WEIGHT                   COMP-1.
       01 WEIGHTS                  COMP-1.
       LINKAGE SECTION.
       01 FRAME.
          05 SCREEN-W              COMP-1.
          05 SCREEN-H              COMP-1.
       COPY WAY.
       01 PIXEL.
          05 PIXEL-X               COMP-1.
          05 PIXEL-Y               COMP-1.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING FRAME PIXEL COLOR-OUT.
       MAIN-LINE.
           MOVE 0 TO OUT-R OUT-G OUT-B WEIGHTS
           COMPUTE COL-NO = FUNCTION INTEGER(PIXEL-X) + 1
           COMPUTE ROW-NO = FUNCTION INTEGER(PIXEL-Y) + 1
           PERFORM ADD-ONE-TAP VARYING TAP FROM -6 BY 1 UNTIL TAP > 6
           COMPUTE OUT-R = OUT-R / WEIGHTS
           COMPUTE OUT-G = OUT-G / WEIGHTS
           COMPUTE OUT-B = OUT-B / WEIGHTS
           GOBACK.

       ADD-ONE-TAP.
           COMPUTE AT-COL = COL-NO + TAP * WAY-X
           COMPUTE AT-ROW = ROW-NO + TAP * WAY-Y
           IF AT-COL >= 1 AND AT-COL <= SCREEN-W AND AT-ROW >= 1
              AND AT-ROW <= SCREEN-H
               COMPUTE WEIGHT = FUNCTION EXP(0 - TAP * TAP
                              / (2 * SPREAD-OUT * SPREAD-OUT * 4))
               ADD WEIGHT TO WEIGHTS
               COMPUTE OUT-R = OUT-R + FROM-R(AT-ROW, AT-COL) * WEIGHT
               COMPUTE OUT-G = OUT-G + FROM-G(AT-ROW, AT-COL) * WEIGHT
               COMPUTE OUT-B = OUT-B + FROM-B(AT-ROW, AT-COL) * WEIGHT
           END-IF.
