      * SAMPLE: one paragraph that reads a texture between its
      * pixels (bilinear), with the texture's names left open. A
      * material COPYs it once for each texture, REPLACING
      * SAMPLE-THE-MAP, THE-MAP-W, THE-MAP-H and THE-MAP-TEXEL. It
      * reads TEX-U and TEX-V, which wrap round, and leaves what it
      * read in TEXEL. Each corner is one MOVE of a whole texel,
      * which the GPU reads in one go.
       SAMPLE-THE-MAP.
           COMPUTE TX = (TEX-U - FUNCTION INTEGER(TEX-U)) * THE-MAP-W
                      - 0.5
           COMPUTE TY = (TEX-V - FUNCTION INTEGER(TEX-V)) * THE-MAP-H
                      - 0.5
           COMPUTE X0 = FUNCTION INTEGER(TX)
           COMPUTE Y0 = FUNCTION INTEGER(TY)
           COMPUTE FX = TX - X0
           COMPUTE FY = TY - Y0
           COMPUTE X1 = FUNCTION MOD(X0 + 1, THE-MAP-W) + 1
           COMPUTE Y1 = FUNCTION MOD(Y0 + 1, THE-MAP-H) + 1
           COMPUTE X0 = FUNCTION MOD(X0, THE-MAP-W) + 1
           COMPUTE Y0 = FUNCTION MOD(Y0, THE-MAP-H) + 1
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
