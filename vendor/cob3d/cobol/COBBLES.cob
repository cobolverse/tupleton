       IDENTIFICATION DIVISION.
       PROGRAM-ID. COBBLES.
      * A material with no textures at all: cobblestones, worked out
      * pixel by pixel in COBOL, lit by the same LIGHTING paragraphs
      * as the model. Stones are laid in courses, every other course
      * half a stone along; each stone has its own colour and wear,
      * the mortar between is rough, and rain has left puddles.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       COPY AMBIENT.
       01 STONE-SIZE               COMP-1 VALUE 2.6.
          88 STONE-SIZE-RANGE      VALUE 0.5 THRU 8.
       01 WETNESS                  COMP-1 VALUE 0.55.
          88 WETNESS-RANGE         VALUE 0 THRU 1.
       01 FADE-FROM                COMP-1 VALUE 40.
       01 FADE-TO                  COMP-1 VALUE 110.
       LOCAL-STORAGE SECTION.
       COPY SHADING.
       01 ALONG-X                  COMP-1.
       01 ALONG-Z                  COMP-1.
       01 COURSE                   COMP-1.
       01 STONE-NO                 COMP-1.
       01 IN-X                     COMP-1.
       01 IN-Z                     COMP-1.
       01 EDGE                     COMP-1.
       01 LUCK                     COMP-1.
       01 PUDDLE                   COMP-1.
       01 RISE                     COMP-1.
       01 FAR-OFF                  COMP-1.
       01 LENGTH-OF                COMP-1.
       LINKAGE SECTION.
       01 FRAME.
          05 CLOCK                 COMP-1.
       01 SPOT.
          05 SPOT-X                COMP-1.
          05 SPOT-Y                COMP-1.
          05 SPOT-Z                COMP-1.
       01 SCENE-CENTRE.
          05 CENTRE-X              COMP-1.
          05 CENTRE-Z              COMP-1.
       COPY LIGHTS.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING FRAME SPOT COLOR-OUT.
       MAIN-LINE.
           PERFORM FIND-THE-STONE
           PERFORM DRESS-THE-STONE
           PERFORM LIGHT-THE-SURFACE
           PERFORM FADE-INTO-THE-HAZE
           MOVE SHADE-R TO OUT-R
           MOVE SHADE-G TO OUT-G
           MOVE SHADE-B TO OUT-B
           GOBACK.

      * Which stone this is, and how far in from its edge.
       FIND-THE-STONE.
           COMPUTE ALONG-Z = SPOT-Z / STONE-SIZE * 1.6
           COMPUTE COURSE = FUNCTION INTEGER(ALONG-Z)
           COMPUTE ALONG-X = SPOT-X / STONE-SIZE
                           + FUNCTION MOD(COURSE, 2) * 0.5
           COMPUTE STONE-NO = FUNCTION INTEGER(ALONG-X)
           COMPUTE IN-X = ALONG-X - STONE-NO
           COMPUTE IN-Z = ALONG-Z - COURSE
           COMPUTE EDGE = FUNCTION MIN(FUNCTION MIN(IN-X, 1 - IN-X)
                        * 1.6, FUNCTION MIN(IN-Z, 1 - IN-Z))
           COMPUTE LUCK = FUNCTION SIN(FUNCTION MOD(STONE-NO, 211)
                          * 127.1 + FUNCTION MOD(COURSE, 197) * 311.7)
                          * 43758.5453
           COMPUTE LUCK = LUCK - FUNCTION INTEGER(LUCK).

      * A stone is domed, so its normal leans out near its edges;
      * the mortar lies flat and low. Puddles fill the low places.
       DRESS-THE-STONE.
           COMPUTE PUDDLE = FUNCTION SIN(SPOT-X * 0.21 + 1.3)
                          * FUNCTION SIN(SPOT-Z * 0.17 - 0.4)
                          + 0.5 * FUNCTION SIN(SPOT-X * 0.53
                                               + SPOT-Z * 0.41)
           COMPUTE PUDDLE = FUNCTION MAX(0, FUNCTION MIN(1,
                            (PUDDLE - 0.55 + WETNESS * 0.5) * 3))
           IF EDGE < 0.07
               MOVE 0.05 TO ALBEDO-R
               MOVE 0.045 TO ALBEDO-G
               MOVE 0.04 TO ALBEDO-B
               MOVE 0.95 TO ROUGHNESS
               MOVE 0.35 TO OCCLUSION
               MOVE 0 TO SN-X SN-Z
               MOVE 1 TO SN-Y
           ELSE
               COMPUTE ALBEDO-R = 0.075 + 0.09 * LUCK
               COMPUTE ALBEDO-G = 0.07 + 0.075 * LUCK
               COMPUTE ALBEDO-B = 0.065 + 0.06 * LUCK
               COMPUTE ROUGHNESS = 0.55 + 0.35 * LUCK
               COMPUTE OCCLUSION = FUNCTION MIN(1, 0.6 + EDGE * 3)
               COMPUTE RISE = FUNCTION MAX(0, 0.3 - EDGE) * 2.4
               COMPUTE SN-X = (IN-X - 0.5) * RISE
               COMPUTE SN-Z = (IN-Z - 0.5) * RISE * 1.6
               MOVE 1 TO SN-Y
           END-IF
      *    Water darkens a stone and makes it shine like glass.
           COMPUTE ALBEDO-R = ALBEDO-R * (1 - 0.5 * PUDDLE)
           COMPUTE ALBEDO-G = ALBEDO-G * (1 - 0.5 * PUDDLE)
           COMPUTE ALBEDO-B = ALBEDO-B * (1 - 0.45 * PUDDLE)
           COMPUTE ROUGHNESS = ROUGHNESS + (0.06 - ROUGHNESS)
                             * PUDDLE
           COMPUTE SN-X = SN-X * (1 - PUDDLE)
           COMPUTE SN-Z = SN-Z * (1 - PUDDLE)
           COMPUTE LENGTH-OF = FUNCTION SQRT(SN-X ** 2 + SN-Y ** 2
                                             + SN-Z ** 2)
           COMPUTE SN-X = SN-X / LENGTH-OF
           COMPUTE SN-Y = SN-Y / LENGTH-OF
           COMPUTE SN-Z = SN-Z / LENGTH-OF
           MOVE 0 TO METALNESS GLOW-R GLOW-G GLOW-B.

      * Far off, the ground goes into the haze of the sky.
       FADE-INTO-THE-HAZE.
           COMPUTE FAR-OFF = FUNCTION SQRT((SPOT-X - CENTRE-X) ** 2
                                         + (SPOT-Z - CENTRE-Z) ** 2)
           COMPUTE FAR-OFF = FUNCTION MAX(0, FUNCTION MIN(1,
                       (FAR-OFF - FADE-FROM) / (FADE-TO - FADE-FROM)))
           COMPUTE FAR-OFF = FAR-OFF * FAR-OFF * (3 - 2 * FAR-OFF)
           COMPUTE SHADE-R = SHADE-R + (HAZE-R - SHADE-R) * FAR-OFF
           COMPUTE SHADE-G = SHADE-G + (HAZE-G - SHADE-G) * FAR-OFF
           COMPUTE SHADE-B = SHADE-B + (HAZE-B - SHADE-B) * FAR-OFF.

       COPY LIGHTING.
