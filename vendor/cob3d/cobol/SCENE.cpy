      * SCENE: the scene graph, as COBOL keeps it on the CPU.
      *
      * Nodes are listed parents first. A node's place is a move,
      * a turn (a quaternion) and a size, and on top of that it
      * can sway: a turn about SWAY-AXIS that rises and falls with
      * the clock, as a lantern swings on a chain. SCENE (the
      * program) works out where every node is in the world.
       01 SCENE.
          05 NODE-COUNT            PIC S9(4) COMP-5.
          05 NODE OCCURS 64 TIMES.
             10 NODE-PARENT        PIC S9(4) COMP-5.
             10 NODE-MOVE.
                15 MOVE-X          COMP-2.
                15 MOVE-Y          COMP-2.
                15 MOVE-Z          COMP-2.
             10 NODE-TURN.
                15 TURN-X          COMP-2.
                15 TURN-Y          COMP-2.
                15 TURN-Z          COMP-2.
                15 TURN-W          COMP-2.
             10 NODE-SIZE.
                15 SIZE-X          COMP-2.
                15 SIZE-Y          COMP-2.
                15 SIZE-Z          COMP-2.
             10 NODE-SWAY.
                15 SWAY-AXIS-X     COMP-2.
                15 SWAY-AXIS-Y     COMP-2.
                15 SWAY-AXIS-Z     COMP-2.
                15 SWAY-DEGREES    COMP-2.
                15 SWAY-SECONDS    COMP-2.
                15 SWAY-PHASE      COMP-2.
      * The camera circles what it looks at. The page says where
      * it would like to be (WANT-), and the camera eases there.
          05 CAMERA.
             10 CAMERA-LOOK-AT.
                15 LOOK-X          COMP-2.
                15 LOOK-Y          COMP-2.
                15 LOOK-Z          COMP-2.
             10 CAMERA-YAW         COMP-2.
             10 CAMERA-PITCH       COMP-2.
             10 CAMERA-DISTANCE    COMP-2.
             10 WANT-YAW           COMP-2.
             10 WANT-PITCH         COMP-2.
             10 WANT-DISTANCE      COMP-2.
             10 CAMERA-DRIFT       COMP-2.
             10 CAMERA-EASE        COMP-2.
             10 CAMERA-FOV         COMP-2.
             10 CAMERA-NEAR        COMP-2.
             10 CAMERA-FAR         COMP-2.
      * Lights. A sun shines along LIGHT-AT; a point light sits at
      * LIGHT-AT in its node, and goes where the node goes. FLICKER
      * is how much a flame wavers, from 0 to 1.
          05 LIGHT-COUNT           PIC S9(4) COMP-5.
          05 LIGHT OCCURS 4 TIMES.
             10 LIGHT-KIND         PIC S9(4) COMP-5.
                88 LIGHT-IS-SUN    VALUE 1.
                88 LIGHT-IS-POINT  VALUE 2.
             10 LIGHT-NODE         PIC S9(4) COMP-5.
             10 LIGHT-AT.
                15 LIGHT-AT-X      COMP-2.
                15 LIGHT-AT-Y      COMP-2.
                15 LIGHT-AT-Z      COMP-2.
             10 LIGHT-TINT.
                15 TINT-R          COMP-2.
                15 TINT-G          COMP-2.
                15 TINT-B          COMP-2.
             10 LIGHT-POWER        COMP-2.
             10 LIGHT-REACH        COMP-2.
             10 LIGHT-FLICKER      COMP-2.
