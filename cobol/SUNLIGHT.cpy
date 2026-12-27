      * SUNLIGHT: the sun's own view, for shadows. SUN-VIEW is its
      * camera and lens in one, looking down the way the light goes, a
      * box round where you are looking. SUN-AT is the middle of the
      * box and SUN-TOWARD the way to the sun, of length 1. SUN-SCALE
      * is how big the SUN picture is beside the screen's.
       01 SUN-VIEW.
          05 SUN-COLUMN OCCURS 4 TIMES.
             10 SV-X               COMP-1.
             10 SV-Y               COMP-1.
             10 SV-Z               COMP-1.
             10 SV-W               COMP-1.
       01 SUN-PLACE.
          05 SUN-AT-X              COMP-1.
          05 SUN-AT-Y              COMP-1.
          05 SUN-AT-Z              COMP-1.
          05 SUN-TOWARD-X          COMP-1.
          05 SUN-TOWARD-Y          COMP-1.
          05 SUN-TOWARD-Z          COMP-1.
          05 SUN-SCALE             COMP-1.
          05 SHADOWS-ON            COMP-1.
