      * SHADING: a point on a surface, as the LIGHTING paragraphs
      * see it. A material fills these in, then PERFORMs
      * LIGHT-THE-SURFACE, which leaves the colour in SHADE-OUT.
       01 SHADE-NORMAL.
          05 SN-X                  COMP-1.
          05 SN-Y                  COMP-1.
          05 SN-Z                  COMP-1.
       01 ALBEDO.
          05 ALBEDO-R              COMP-1.
          05 ALBEDO-G              COMP-1.
          05 ALBEDO-B              COMP-1.
       01 METALNESS                COMP-1.
       01 ROUGHNESS                COMP-1.
       01 OCCLUSION                COMP-1.
       01 GLOW.
          05 GLOW-R                COMP-1.
          05 GLOW-G                COMP-1.
          05 GLOW-B                COMP-1.
       01 SHADE-OUT.
          05 SHADE-R               COMP-1.
          05 SHADE-G               COMP-1.
          05 SHADE-B               COMP-1.
      * Working space for the paragraphs.
       01 LIGHT-NO                 PIC S9(9) COMP-5.
       01 THIS-LIGHT.
          05 LT-X                  COMP-1.
          05 LT-Y                  COMP-1.
          05 LT-Z                  COMP-1.
          05 LT-KIND               COMP-1.
       01 THIS-COLOR.
          05 LC-R                  COMP-1.
          05 LC-G                  COMP-1.
          05 LC-B                  COMP-1.
          05 LC-REACH              COMP-1.
       01 TO-EYE.
          05 TE-X                  COMP-1.
          05 TE-Y                  COMP-1.
          05 TE-Z                  COMP-1.
       01 TO-LIGHT.
          05 TL-X                  COMP-1.
          05 TL-Y                  COMP-1.
          05 TL-Z                  COMP-1.
       01 HALFWAY.
          05 HW-X                  COMP-1.
          05 HW-Y                  COMP-1.
          05 HW-Z                  COMP-1.
       01 BASE-SHINE.
          05 F0-R                  COMP-1.
          05 F0-G                  COMP-1.
          05 F0-B                  COMP-1.
       01 FRESNEL.
          05 FR-R                  COMP-1.
          05 FR-G                  COMP-1.
          05 FR-B                  COMP-1.
       01 ADDED-UP.
          05 SUM-R                 COMP-1.
          05 SUM-G                 COMP-1.
          05 SUM-B                 COMP-1.
       01 HEMISPHERE.
          05 HEMI-R                COMP-1.
          05 HEMI-G                COMP-1.
          05 HEMI-B                COMP-1.
       01 DISTANCE-TO              COMP-1.
       01 FALLOFF                  COMP-1.
       01 EDGE-FADE                COMP-1.
       01 N-DOT-V                  COMP-1.
       01 N-DOT-L                  COMP-1.
       01 N-DOT-H                  COMP-1.
       01 V-DOT-H                  COMP-1.
       01 ALPHA-2                  COMP-1.
       01 SPREAD                   COMP-1.
       01 HIDING                   COMP-1.
       01 K-ROUGH                  COMP-1.
       01 SPECULAR                 COMP-1.
       01 MAG                     COMP-1.
       01 MIX-T                    COMP-1.
