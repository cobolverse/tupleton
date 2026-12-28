      * LIGHTING: the paragraphs every material PERFORMs. Physically
      * based: a microfacet highlight (GGX, Smith, Schlick) and a
      * Lambert body, for each light, then the sky all around, then
      * what the surface gives off itself, then the film.
      *
      * Before LIGHT-THE-SURFACE: SHADE-NORMAL (of length 1), the
      * SPOT it is at, ALBEDO, METALNESS, ROUGHNESS, OCCLUSION and
      * GLOW. Lights come from LIGHTS. Dials come from WORKING-
      * STORAGE: EXPOSURE, and SKY-R/G/B and GROUND-R/G/B.
       LIGHT-THE-SURFACE.
           COMPUTE TE-X = EYE-X - SPOT-X
           COMPUTE TE-Y = EYE-Y - SPOT-Y
           COMPUTE TE-Z = EYE-Z - SPOT-Z
           COMPUTE MAG = FUNCTION SQRT(TE-X * TE-X + TE-Y * TE-Y
                                        + TE-Z * TE-Z) + 0.000001
           COMPUTE TE-X = TE-X / MAG
           COMPUTE TE-Y = TE-Y / MAG
           COMPUTE TE-Z = TE-Z / MAG
           COMPUTE N-DOT-V = SN-X * TE-X + SN-Y * TE-Y + SN-Z * TE-Z
           COMPUTE N-DOT-V = FUNCTION MAX(N-DOT-V, 0.0001)
           COMPUTE ROUGHNESS = FUNCTION MAX(ROUGHNESS, 0.045)
           COMPUTE ALPHA-2 = ROUGHNESS ** 4
           COMPUTE K-ROUGH = (ROUGHNESS + 1) ** 2 / 8
      *    Metal shines in its own colour; anything else in grey.
           COMPUTE F0-R = 0.04 + (ALBEDO-R - 0.04) * METALNESS
           COMPUTE F0-G = 0.04 + (ALBEDO-G - 0.04) * METALNESS
           COMPUTE F0-B = 0.04 + (ALBEDO-B - 0.04) * METALNESS
           MOVE 0 TO SUM-R SUM-G SUM-B
           PERFORM SHINE-ONE-LIGHT VARYING LIGHT-NO FROM 1 BY 1
                   UNTIL LIGHT-NO > LIGHTS-ON
           PERFORM SKY-ALL-AROUND
           COMPUTE SHADE-R = (SUM-R + GLOW-R) * EXPOSURE
           COMPUTE SHADE-G = (SUM-G + GLOW-G) * EXPOSURE
           COMPUTE SHADE-B = (SUM-B + GLOW-B) * EXPOSURE
           PERFORM DEVELOP-THE-FILM.

      * One light: how much reaches the spot, then how much of that
      * the surface sends to the eye.
       SHINE-ONE-LIGHT.
           MOVE LIGHT-PLACE(LIGHT-NO) TO THIS-LIGHT
           MOVE LIGHT-COLOR(LIGHT-NO) TO THIS-COLOR
           IF LT-KIND = 1
               MOVE LT-X TO TL-X
               MOVE LT-Y TO TL-Y
               MOVE LT-Z TO TL-Z
               MOVE 1 TO FALLOFF
           ELSE
               COMPUTE TL-X = LT-X - SPOT-X
               COMPUTE TL-Y = LT-Y - SPOT-Y
               COMPUTE TL-Z = LT-Z - SPOT-Z
               COMPUTE DISTANCE-TO = FUNCTION SQRT(TL-X * TL-X
                                 + TL-Y * TL-Y + TL-Z * TL-Z) + 0.0001
               COMPUTE TL-X = TL-X / DISTANCE-TO
               COMPUTE TL-Y = TL-Y / DISTANCE-TO
               COMPUTE TL-Z = TL-Z / DISTANCE-TO
      *        The square of the distance, faded out at its reach.
               COMPUTE EDGE-FADE = 1 - (DISTANCE-TO
                                        / LC-REACH) ** 4
               COMPUTE EDGE-FADE = FUNCTION MAX(EDGE-FADE, 0) ** 2
               COMPUTE FALLOFF = EDGE-FADE / (DISTANCE-TO ** 2 + 1)
           END-IF
           COMPUTE N-DOT-L = SN-X * TL-X + SN-Y * TL-Y + SN-Z * TL-Z
           IF N-DOT-L > 0 AND FALLOFF > 0
               COMPUTE HW-X = TL-X + TE-X
               COMPUTE HW-Y = TL-Y + TE-Y
               COMPUTE HW-Z = TL-Z + TE-Z
               COMPUTE MAG = FUNCTION SQRT(HW-X * HW-X + HW-Y * HW-Y
                                            + HW-Z * HW-Z) + 0.000001
               COMPUTE N-DOT-H = (SN-X * HW-X + SN-Y * HW-Y
                                  + SN-Z * HW-Z) / MAG
               COMPUTE N-DOT-H = FUNCTION MAX(N-DOT-H, 0)
               COMPUTE V-DOT-H = (TE-X * HW-X + TE-Y * HW-Y
                                  + TE-Z * HW-Z) / MAG
               COMPUTE V-DOT-H = FUNCTION MAX(V-DOT-H, 0)
      *        How many tiny facets face halfway between, and how
      *        many of those the others hide.
               COMPUTE SPREAD = ALPHA-2 / (FUNCTION PI
                     * (N-DOT-H * N-DOT-H * (ALPHA-2 - 1) + 1) ** 2)
               COMPUTE HIDING = N-DOT-V
                     / (N-DOT-V * (1 - K-ROUGH) + K-ROUGH)
                     * N-DOT-L / (N-DOT-L * (1 - K-ROUGH) + K-ROUGH)
               COMPUTE SPECULAR = SPREAD * HIDING
                                / (4 * N-DOT-V * N-DOT-L + 0.0001)
               COMPUTE MIX-T = (1 - V-DOT-H) ** 5
               COMPUTE FR-R = F0-R + (1 - F0-R) * MIX-T
               COMPUTE FR-G = F0-G + (1 - F0-G) * MIX-T
               COMPUTE FR-B = F0-B + (1 - F0-B) * MIX-T
               COMPUTE SUM-R = SUM-R + LC-R * FALLOFF
                     * N-DOT-L * (FR-R * SPECULAR + (1 - FR-R)
                     * (1 - METALNESS) * ALBEDO-R / FUNCTION PI)
               COMPUTE SUM-G = SUM-G + LC-G * FALLOFF
                     * N-DOT-L * (FR-G * SPECULAR + (1 - FR-G)
                     * (1 - METALNESS) * ALBEDO-G / FUNCTION PI)
               COMPUTE SUM-B = SUM-B + LC-B * FALLOFF
                     * N-DOT-L * (FR-B * SPECULAR + (1 - FR-B)
                     * (1 - METALNESS) * ALBEDO-B / FUNCTION PI)
           END-IF.

      * The sky above and the ground below light everything a
      * little: a body in the colour of where its normal points, a
      * sheen in the colour of where its reflection points.
       SKY-ALL-AROUND.
           COMPUTE MIX-T = 0.5 + 0.5 * SN-Y
           COMPUTE HEMI-R = GROUND-R + (SKY-R - GROUND-R) * MIX-T
           COMPUTE HEMI-G = GROUND-G + (SKY-G - GROUND-G) * MIX-T
           COMPUTE HEMI-B = GROUND-B + (SKY-B - GROUND-B) * MIX-T
           COMPUTE SUM-R = SUM-R + HEMI-R * OCCLUSION * ALBEDO-R
                         * (1 - METALNESS)
           COMPUTE SUM-G = SUM-G + HEMI-G * OCCLUSION * ALBEDO-G
                         * (1 - METALNESS)
           COMPUTE SUM-B = SUM-B + HEMI-B * OCCLUSION * ALBEDO-B
                         * (1 - METALNESS)
           COMPUTE MIX-T = 0.5 + 0.5 * (2 * N-DOT-V * SN-Y - TE-Y)
           COMPUTE MIX-T = FUNCTION MAX(0, FUNCTION MIN(1, MIX-T))
           COMPUTE HEMI-R = GROUND-R + (SKY-R - GROUND-R) * MIX-T
           COMPUTE HEMI-G = GROUND-G + (SKY-G - GROUND-G) * MIX-T
           COMPUTE HEMI-B = GROUND-B + (SKY-B - GROUND-B) * MIX-T
           COMPUTE MAG = (1 - N-DOT-V) ** 5 * (1 - ROUGHNESS)
           COMPUTE SUM-R = SUM-R + HEMI-R * OCCLUSION
                 * (F0-R + (1 - F0-R) * MAG) * (1 - ROUGHNESS * 0.7)
           COMPUTE SUM-G = SUM-G + HEMI-G * OCCLUSION
                 * (F0-G + (1 - F0-G) * MAG) * (1 - ROUGHNESS * 0.7)
           COMPUTE SUM-B = SUM-B + HEMI-B * OCCLUSION
                 * (F0-B + (1 - F0-B) * MAG) * (1 - ROUGHNESS * 0.7).

      * Film: bright light rolls off instead of clipping (ACES, as
      * Krzysztof Narkowicz fitted it), then it is gamma-encoded.
       DEVELOP-THE-FILM.
           COMPUTE SHADE-R = FUNCTION MAX(SHADE-R, 0)
           COMPUTE SHADE-G = FUNCTION MAX(SHADE-G, 0)
           COMPUTE SHADE-B = FUNCTION MAX(SHADE-B, 0)
           COMPUTE SHADE-R = SHADE-R * (2.51 * SHADE-R + 0.03)
                 / (SHADE-R * (2.43 * SHADE-R + 0.59) + 0.14)
           COMPUTE SHADE-G = SHADE-G * (2.51 * SHADE-G + 0.03)
                 / (SHADE-G * (2.43 * SHADE-G + 0.59) + 0.14)
           COMPUTE SHADE-B = SHADE-B * (2.51 * SHADE-B + 0.03)
                 / (SHADE-B * (2.43 * SHADE-B + 0.59) + 0.14)
           COMPUTE SHADE-R = FUNCTION MIN(SHADE-R, 1) ** 0.4545
           COMPUTE SHADE-G = FUNCTION MIN(SHADE-G, 1) ** 0.4545
           COMPUTE SHADE-B = FUNCTION MIN(SHADE-B, 1) ** 0.4545.
