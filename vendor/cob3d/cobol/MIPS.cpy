      * MIPS: SAMPLE with mipmaps. A texture's table holds it at full
      * size and, beside it, its copies at a half, a quarter and so
      * on (cob3d lays them out as it loads the model). This reads
      * the two copies whose texels are nearest a pixel apart on the
      * screen, between their texels (bilinear), and blends the two
      * (trilinear), as a GPU's own sampler does. With BLEND-LEVELS
      * 0, it reads the one nearest copy, half the reads.
      *
      * A material COPYs it once for each texture, REPLACING
      * SAMPLE-THE-MAP, READ-THE-LEVEL, THE-MAP-W, THE-MAP-H,
      * THE-MAP-SIZE, THE-MAP-LEVELS and THE-MAP-TEXEL. Before it,
      * TEXEL-SPAN is how many texture units one pixel covers.
       SAMPLE-THE-MAP.
           COMPUTE LOD = FUNCTION LOG(FUNCTION MAX(TEXEL-SPAN
                       * THE-MAP-SIZE, 0.000001)) / 0.69314718
           COMPUTE LOD = FUNCTION MAX(0,
                         FUNCTION MIN(LOD, THE-MAP-LEVELS - 1))
           IF BLEND-LEVELS = 0
               COMPUTE LEVEL-NO = FUNCTION INTEGER(LOD + 0.5)
               MOVE 0 TO LOD-MIX
           ELSE
               COMPUTE LEVEL-NO = FUNCTION INTEGER(LOD)
               COMPUTE LOD-MIX = LOD - LEVEL-NO
           END-IF
           PERFORM READ-THE-LEVEL
           IF LOD-MIX > 0.01
               MOVE TEXEL TO TEXEL-LOW
               ADD 1 TO LEVEL-NO
               PERFORM READ-THE-LEVEL
               COMPUTE TEXEL-R = LOW-R + (TEXEL-R - LOW-R) * LOD-MIX
               COMPUTE TEXEL-G = LOW-G + (TEXEL-G - LOW-G) * LOD-MIX
               COMPUTE TEXEL-B = LOW-B + (TEXEL-B - LOW-B) * LOD-MIX
               COMPUTE TEXEL-A = LOW-A + (TEXEL-A - LOW-A) * LOD-MIX
           END-IF.

      * One copy: where it is on the sheet, then between its texels.
       READ-THE-LEVEL.
           COMPUTE LEVEL-W = THE-MAP-W / 2 ** LEVEL-NO
           COMPUTE LEVEL-H = THE-MAP-H / 2 ** LEVEL-NO
           IF LEVEL-NO = 0
               MOVE 0 TO LEVEL-X LEVEL-Y
           ELSE
               MOVE THE-MAP-W TO LEVEL-X
               COMPUTE LEVEL-Y = THE-MAP-H - LEVEL-H * 2
           END-IF
           COMPUTE TX = (TEX-U - FUNCTION INTEGER(TEX-U)) * LEVEL-W
                      - 0.5
           COMPUTE TY = (TEX-V - FUNCTION INTEGER(TEX-V)) * LEVEL-H
                      - 0.5
           COMPUTE X0 = FUNCTION INTEGER(TX)
           COMPUTE Y0 = FUNCTION INTEGER(TY)
           COMPUTE FX = TX - X0
           COMPUTE FY = TY - Y0
           COMPUTE X1 = FUNCTION MOD(X0 + 1, LEVEL-W) + 1 + LEVEL-X
           COMPUTE Y1 = FUNCTION MOD(Y0 + 1, LEVEL-H) + 1 + LEVEL-Y
           COMPUTE X0 = FUNCTION MOD(X0, LEVEL-W) + 1 + LEVEL-X
           COMPUTE Y0 = FUNCTION MOD(Y0, LEVEL-H) + 1 + LEVEL-Y
           MOVE THE-MAP-TEXEL(Y0, X0) TO CORNER-00
           MOVE THE-MAP-TEXEL(Y0, X1) TO CORNER-10
           MOVE THE-MAP-TEXEL(Y1, X0) TO CORNER-01
           MOVE THE-MAP-TEXEL(Y1, X1) TO CORNER-11
           COMPUTE TEXEL-R = (C00-R + (C10-R - C00-R) * FX) * (1 - FY)
                           + (C01-R + (C11-R - C01-R) * FX) * FY
           COMPUTE TEXEL-G = (C00-G + (C10-G - C00-G) * FX) * (1 - FY)
                           + (C01-G + (C11-G - C01-G) * FX) * FY
           COMPUTE TEXEL-B = (C00-B + (C10-B - C00-B) * FX) * (1 - FY)
                           + (C01-B + (C11-B - C01-B) * FX) * FY
           COMPUTE TEXEL-A = (C00-A + (C10-A - C00-A) * FX) * (1 - FY)
                           + (C01-A + (C11-A - C01-A) * FX) * FY.
