       IDENTIFICATION DIVISION.
       PROGRAM-ID. BRIGHT.
      *----------------------------------------------------------------
      * The first step of the glow: the picture at a quarter of its
      * size, each pixel the mean of sixteen, keeping only the light
      * above THRESHOLD, with a soft knee, so that only what is far
      * brighter than white spills over what is round it.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 THRESHOLD                COMP-1 VALUE 1.3.
          88 THRESHOLD-RANGE       VALUE 0 THRU 4.
       01 KNEE                     COMP-1 VALUE 0.6.
       COPY SHRINK.
       LOCAL-STORAGE SECTION.
       01 COL-NO                   PIC S9(9) COMP-5.
       01 ROW-NO                   PIC S9(9) COMP-5.
       01 STEP-X                   PIC S9(9) COMP-5.
       01 STEP-Y                   PIC S9(9) COMP-5.
       01 SUM-R                    COMP-1.
       01 SUM-G                    COMP-1.
       01 SUM-B                    COMP-1.
       01 LEVEL                    COMP-1.
       01 KEEP                     COMP-1.
       LINKAGE SECTION.
       COPY FROM.
       01 PIXEL.
          05 PIXEL-X               COMP-1.
          05 PIXEL-Y               COMP-1.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING PIXEL COLOR-OUT.
       MAIN-LINE.
           MOVE 0 TO SUM-R SUM-G SUM-B
           COMPUTE COL-NO = FUNCTION INTEGER(PIXEL-X) * 4 + 1
           COMPUTE ROW-NO = FUNCTION INTEGER(PIXEL-Y) * 4 + 1
           PERFORM VARYING STEP-Y FROM 0 BY 1 UNTIL STEP-Y > 3
               PERFORM VARYING STEP-X FROM 0 BY 1 UNTIL STEP-X > 3
                   ADD FROM-R(ROW-NO + STEP-Y, COL-NO + STEP-X)
                       TO SUM-R
                   ADD FROM-G(ROW-NO + STEP-Y, COL-NO + STEP-X)
                       TO SUM-G
                   ADD FROM-B(ROW-NO + STEP-Y, COL-NO + STEP-X)
                       TO SUM-B
               END-PERFORM
           END-PERFORM
           COMPUTE SUM-R = SUM-R / 16
           COMPUTE SUM-G = SUM-G / 16
           COMPUTE SUM-B = SUM-B / 16
           IF KEEP-ALL = 1
               MOVE SUM-R TO OUT-R
               MOVE SUM-G TO OUT-G
               MOVE SUM-B TO OUT-B
               GOBACK
           END-IF
           COMPUTE LEVEL = FUNCTION MAX(SUM-R, FUNCTION MAX(SUM-G,
                           SUM-B)) + 0.0001
           COMPUTE KEEP = FUNCTION MAX(0, LEVEL - THRESHOLD + KNEE)
           COMPUTE KEEP = FUNCTION MIN(KEEP, 2 * KNEE)
           COMPUTE KEEP = KEEP * KEEP / (4 * KNEE)
           COMPUTE KEEP = FUNCTION MAX(KEEP, LEVEL - THRESHOLD) / LEVEL
           COMPUTE OUT-R = SUM-R * KEEP
           COMPUTE OUT-G = SUM-G * KEEP
           COMPUTE OUT-B = SUM-B * KEEP
           GOBACK.
