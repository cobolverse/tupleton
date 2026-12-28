      * LIGHTS: the lights as the GPU reads them, in the world, and
      * where the eye is. KIND is 1 for a sun, 2 for a point light;
      * a sun's PLACE is the way its light comes from.
       01 LIGHT-PLACES.
          05 LIGHT-PLACE OCCURS 4 TIMES.
             10 PLACE-X            COMP-1.
             10 PLACE-Y            COMP-1.
             10 PLACE-Z            COMP-1.
             10 PLACE-KIND         COMP-1.
       01 LIGHT-COLORS.
          05 LIGHT-COLOR OCCURS 4 TIMES.
             10 COLOR-R            COMP-1.
             10 COLOR-G            COMP-1.
             10 COLOR-B            COMP-1.
             10 COLOR-REACH        COMP-1.
       01 LIGHTS-ON                COMP-1.
       01 EYE.
          05 EYE-X                 COMP-1.
          05 EYE-Y                 COMP-1.
          05 EYE-Z                 COMP-1.
