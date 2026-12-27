      * NOISE: smooth noise in three dimensions, for worlds, stars and
      * the dust between them. Each corner of a unit cube gets a number
      * from a hash of where it is, and a point between them blends
      * the eight, eased so that no seam shows. COPY it at the end of
      * the PROCEDURE DIVISION, and COPY NOISEWS in LOCAL-STORAGE.
       NOISE-AT.
           COMPUTE N-IX = FUNCTION INTEGER(NOISE-X)
           COMPUTE N-IY = FUNCTION INTEGER(NOISE-Y)
           COMPUTE N-IZ = FUNCTION INTEGER(NOISE-Z)
           COMPUTE N-FX = NOISE-X - N-IX
           COMPUTE N-FY = NOISE-Y - N-IY
           COMPUTE N-FZ = NOISE-Z - N-IZ
           COMPUTE N-FX = N-FX * N-FX * (3 - 2 * N-FX)
           COMPUTE N-FY = N-FY * N-FY * (3 - 2 * N-FY)
           COMPUTE N-FZ = N-FZ * N-FZ * (3 - 2 * N-FZ)
           COMPUTE N-SALT = FUNCTION INTEGER(NOISE-SEED * 7)
           COMPUTE N-CX = N-IX + 0
           COMPUTE N-CY = N-IY + 0
           COMPUTE N-CZ = N-IZ + 0
           PERFORM HASH-CORNER
           MOVE N-HASH TO N-A
           COMPUTE N-CX = N-IX + 1
           COMPUTE N-CY = N-IY + 0
           COMPUTE N-CZ = N-IZ + 0
           PERFORM HASH-CORNER
           MOVE N-HASH TO N-B
           COMPUTE N-CX = N-IX + 0
           COMPUTE N-CY = N-IY + 1
           COMPUTE N-CZ = N-IZ + 0
           PERFORM HASH-CORNER
           MOVE N-HASH TO N-C
           COMPUTE N-CX = N-IX + 1
           COMPUTE N-CY = N-IY + 1
           COMPUTE N-CZ = N-IZ + 0
           PERFORM HASH-CORNER
           MOVE N-HASH TO N-D
           COMPUTE N-CX = N-IX + 0
           COMPUTE N-CY = N-IY + 0
           COMPUTE N-CZ = N-IZ + 1
           PERFORM HASH-CORNER
           MOVE N-HASH TO N-E
           COMPUTE N-CX = N-IX + 1
           COMPUTE N-CY = N-IY + 0
           COMPUTE N-CZ = N-IZ + 1
           PERFORM HASH-CORNER
           MOVE N-HASH TO N-F
           COMPUTE N-CX = N-IX + 0
           COMPUTE N-CY = N-IY + 1
           COMPUTE N-CZ = N-IZ + 1
           PERFORM HASH-CORNER
           MOVE N-HASH TO N-G
           COMPUTE N-CX = N-IX + 1
           COMPUTE N-CY = N-IY + 1
           COMPUTE N-CZ = N-IZ + 1
           PERFORM HASH-CORNER
           MOVE N-HASH TO N-H
           COMPUTE N-A = N-A + (N-B - N-A) * N-FX
           COMPUTE N-C = N-C + (N-D - N-C) * N-FX
           COMPUTE N-E = N-E + (N-F - N-E) * N-FX
           COMPUTE N-G = N-G + (N-H - N-G) * N-FX
           COMPUTE N-A = N-A + (N-C - N-A) * N-FY
           COMPUTE N-E = N-E + (N-G - N-E) * N-FY
           COMPUTE NOISE = N-A + (N-E - N-A) * N-FZ.

      * A corner's number, from whole numbers only, so a corner is
      * the same number from either cube it belongs to, on any GPU: a
      * square-and-mod shuffle of 289 (34n + 1)n, once per axis.
       HASH-CORNER.
           COMPUTE N-HASH = FUNCTION MOD(N-CX, 289)
           COMPUTE N-HASH = FUNCTION MOD((N-HASH * 34 + 1) * N-HASH,
                                         289)
           COMPUTE N-HASH = FUNCTION MOD(N-HASH + N-CY, 289)
           COMPUTE N-HASH = FUNCTION MOD((N-HASH * 34 + 1) * N-HASH,
                                         289)
           COMPUTE N-HASH = FUNCTION MOD(N-HASH + N-CZ + N-SALT, 289)
           COMPUTE N-HASH = FUNCTION MOD((N-HASH * 34 + 1) * N-HASH,
                                         289) / 289.

      * Four octaves, or as many as OCTAVES says, added up.
       ROUGH-AT.
           MOVE NOISE-X TO N-SX
           MOVE NOISE-Y TO N-SY
           MOVE NOISE-Z TO N-SZ
           MOVE 0 TO N-SUM
           MOVE 0.5 TO N-LOUD
           MOVE 1 TO N-FINE
           PERFORM VARYING OCTAVE FROM 1 BY 1 UNTIL OCTAVE > OCTAVES
               COMPUTE NOISE-X = N-SX * N-FINE + OCTAVE * 3.1
               COMPUTE NOISE-Y = N-SY * N-FINE - OCTAVE * 1.7
               COMPUTE NOISE-Z = N-SZ * N-FINE + OCTAVE * 2.3
               PERFORM NOISE-AT
               COMPUTE N-SUM = N-SUM + NOISE * N-LOUD
               COMPUTE N-LOUD = N-LOUD * 0.5
               COMPUTE N-FINE = N-FINE * 2.03
           END-PERFORM
           COMPUTE ROUGH = N-SUM / (1 - N-LOUD * 2)
           MOVE N-SX TO NOISE-X
           MOVE N-SY TO NOISE-Y
           MOVE N-SZ TO NOISE-Z.
