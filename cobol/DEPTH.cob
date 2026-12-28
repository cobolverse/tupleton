       IDENTIFICATION DIVISION.
       PROGRAM-ID. DEPTH.
      *----------------------------------------------------------------
      * The shadows, first: every machine and tree drawn again, from
      * the sun, into the SUN picture. Each pixel keeps how near the
      * sun the nearest thing there is, from 0 to 1 across the sun's
      * box, in two parts so that even a picture of bytes keeps it
      * fine enough. PAINT and LAND read it back.
      *----------------------------------------------------------------
       DATA DIVISION.
       LOCAL-STORAGE SECTION.
       01 NEAR                     COMP-1.
       01 COARSE                   COMP-1.
       LINKAGE SECTION.
       COPY SURFACE.
       COPY HANDED.
       COPY SUNLIGHT.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING SPOT FACING KIT TINT ON-SHAPE
                                SHAPE-FACING CORNERS-OFF COLOR-OUT.
       KEEP-HOW-NEAR.
           COMPUTE NEAR = ((SPOT-X - SUN-AT-X) * SUN-TOWARD-X
                  + (SPOT-Y - SUN-AT-Y) * SUN-TOWARD-Y
                  + (SPOT-Z - SUN-AT-Z) * SUN-TOWARD-Z + 64) / 128
           COMPUTE NEAR = FUNCTION MAX(0.004, FUNCTION MIN(0.996,
                          NEAR))
           COMPUTE COARSE = FUNCTION INTEGER(NEAR * 255) / 255
           MOVE COARSE TO OUT-R
           COMPUTE OUT-G = (NEAR - COARSE) * 255
           MOVE 0 TO OUT-B
           GOBACK.
