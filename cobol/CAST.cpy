      * CAST: who is on the stage this frame. The page fills one row
      * for each actor: where it is (and how big), how it is turned (a
      * quaternion), its paint (and how bright it is lit up), and what
      * it is: its shape, how hard it is working, a clock of its own
      * and a number of its own. A row whose shape is 0 is empty. Each
      * draw takes its run of rows, from FIRST-ACTOR on, a thousand
      * and twenty-four to a row of the table.
       01 ACTOR-PLACES.
          05 PLACE-ROW OCCURS 16 TIMES.
             10 ACTOR-PLACE OCCURS 1024 TIMES.
                15 PLACE-X         COMP-1.
                15 PLACE-Y         COMP-1.
                15 PLACE-Z         COMP-1.
                15 PLACE-SIZE      COMP-1.
       01 ACTOR-TURNS.
          05 TURN-ROW OCCURS 16 TIMES.
             10 ACTOR-TURN OCCURS 1024 TIMES.
                15 TURN-X          COMP-1.
                15 TURN-Y          COMP-1.
                15 TURN-Z          COMP-1.
                15 TURN-W          COMP-1.
       01 ACTOR-PAINTS.
          05 PAINT-ROW OCCURS 16 TIMES.
             10 ACTOR-PAINT OCCURS 1024 TIMES.
                15 PAINT-R         COMP-1.
                15 PAINT-G         COMP-1.
                15 PAINT-B         COMP-1.
                15 PAINT-FLASH     COMP-1.
       01 ACTOR-MORES.
          05 MORE-ROW OCCURS 16 TIMES.
             10 ACTOR-MORE OCCURS 1024 TIMES.
                15 MORE-SHAPE      COMP-1.
                15 MORE-GLOW       COMP-1.
                15 MORE-AGE        COMP-1.
                15 MORE-OWN        COMP-1.
       01 FIRST-ACTOR              COMP-1.
       01 SHAPE-NO                 COMP-1.
       01 FOR-SUN                  COMP-1.
