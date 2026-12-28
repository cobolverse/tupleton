      * HANDED: what CRAFT hands a material, for every pixel,
      * besides cob3d's SPOT and FACING: the paint and how lit it is,
      * the actor's colour, where the pixel is on the shape itself,
      * which way that faces there, and how far it is from each
      * corner of its triangle (so an edge can catch the light).
       01 KIT.
          05 KIT-PAINT             COMP-1.
          05 KIT-FLASH             COMP-1.
          05 KIT-GLOW              COMP-1.
          05 KIT-SHADE             COMP-1.
       01 TINT.
          05 TINT-R                COMP-1.
          05 TINT-G                COMP-1.
          05 TINT-B                COMP-1.
          05 TINT-OWN              COMP-1.
       01 ON-SHAPE.
          05 ON-X                  COMP-1.
          05 ON-Y                  COMP-1.
          05 ON-Z                  COMP-1.
          05 ON-AGE                COMP-1.
       01 SHAPE-FACING.
          05 SF-X                  COMP-1.
          05 SF-Y                  COMP-1.
          05 SF-Z                  COMP-1.
       01 CORNERS-OFF.
          05 OFF-A                 COMP-1.
          05 OFF-B                 COMP-1.
          05 OFF-C                 COMP-1.
