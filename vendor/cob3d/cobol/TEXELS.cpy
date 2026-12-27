      * TEXELS: the working space of SAMPLE.
       01 TEXEL.
          05 TEXEL-R               COMP-1.
          05 TEXEL-G               COMP-1.
          05 TEXEL-B               COMP-1.
          05 TEXEL-A               COMP-1.
       01 CORNER-00.
          05 C00-R                COMP-1.
          05 C00-G                COMP-1.
          05 C00-B                COMP-1.
          05 C00-A                COMP-1.
       01 CORNER-10.
          05 C10-R                COMP-1.
          05 C10-G                COMP-1.
          05 C10-B                COMP-1.
          05 C10-A                COMP-1.
       01 CORNER-01.
          05 C01-R                COMP-1.
          05 C01-G                COMP-1.
          05 C01-B                COMP-1.
          05 C01-A                COMP-1.
       01 CORNER-11.
          05 C11-R                COMP-1.
          05 C11-G                COMP-1.
          05 C11-B                COMP-1.
          05 C11-A                COMP-1.
       01 TX                       COMP-1.
       01 TY                       COMP-1.
       01 FX                       COMP-1.
       01 FY                       COMP-1.
       01 X0                       PIC S9(9) COMP-5.
       01 X1                       PIC S9(9) COMP-5.
       01 Y0                       PIC S9(9) COMP-5.
       01 Y1                       PIC S9(9) COMP-5.
      * And of MIPS: which copy, and the one it blends with.
       01 TEXEL-SPAN               COMP-1.
       01 LOD                      COMP-1.
       01 LOD-MIX                  COMP-1.
       01 LEVEL-NO                 PIC S9(9) COMP-5.
       01 LEVEL-W                  PIC S9(9) COMP-5.
       01 LEVEL-H                  PIC S9(9) COMP-5.
       01 LEVEL-X                  PIC S9(9) COMP-5.
       01 LEVEL-Y                  PIC S9(9) COMP-5.
       01 TEXEL-LOW.
          05 LOW-R                  COMP-1.
          05 LOW-G                  COMP-1.
          05 LOW-B                  COMP-1.
          05 LOW-A                  COMP-1.
