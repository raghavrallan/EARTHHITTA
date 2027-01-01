-- Merchant catalog and page copy. No customers, orders, reviews, or newsletter addresses.

insert into public.store_settings (
  id, announcement, free_shipping_threshold_cents, shipping_cents, minimum_order_cents, tax_rate_bps,
  low_stock_threshold, currency, sanctuary_eyebrow, sanctuary_title, sanctuary_body,
  sanctuary_note, footer_blurb, footer_origin_label, footer_origin, newsletter_title, newsletter_body
) values (
  1,
  -- {{minimum_order}} is replaced at read time from minimum_order_cents (never hardcode a rupee amount here).
  'Handcrafted in Small Batches | Rooted in Nature — Complimentary ritual sample with all orders over {{minimum_order}}',
  7500,
  800,
  19900,
  0,
  8,
  'INR',
  'Join the Botanical Sanctuary',
  'Stay Close to Nature',
  'Discover thoughtful rituals, harvest drop schedules, private herbalist consultations, and a little quiet inspiration for everyday grounded living.',
  'We respect your silence. Zero spam, only mindful dispatches timed to lunar harvest drops.',
  'Handcrafted with timeless botanical wisdom. Small-batch ayurvedic preparations, uncompromised single-origin sourcing, and tactile luxury formulated for discerning modern rituals.',
  'Apothecary Origin',
  'Western Ghats & Himalayas, India',
  'Stay Close to Nature',
  'Receive notes on traditional herbal harvests, seasonal botanical drops, and conscious living.'
);

insert into public.collections (id, slug, name, eyebrow, description, image_url, image_alt, sort_order, headline) values
(
  'a0000000-0000-4000-8000-000000000001',
  'teas',
  'Mind & Gut Herbal Teas',
  'Internal Harmony',
  'Thoughtfully blended adaptogenic infusions, loose-leaf flowers, and digestive roots crafted for sacred daily tea ceremonies.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDEyH04s47TN2zy3Djpf-kqx_BWQHy9tJMLCKq2yVVLWPZqqi9jRpkn0tcg5Uv50-YOV1177jmzRYJQqlzTVIJnQ03PU7e-6-OJe90ZVCdrNYbWT-cGkG4YWHg7cob3N-6htw72j30sasOK0UXfAc17rCvmQtaBo5NGgKszQfjECMF0jXNUG7G1jNzLDmrOnZSRTH1-xS8ndAiuO__kkoI77L3UJC4qpDvgoyTAKNmU',
  'Loose-leaf chamomile, hibiscus, cardamom, and cinnamon in a speckled ceramic bowl on linen.',
  1,
  'A Gentle Ritual in Every Sip.'
),
(
  'a0000000-0000-4000-8000-000000000002',
  'face-oils-ubtans',
  'Face Oils & Ubtans',
  'Skin Vitality',
  'Time-honored botanical skincare inspired by classical Ayurvedic recipes with wild Kashmiri saffron and pure sandalwood pastes.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDBQDZX2JbQ1ULS9m2BZSJwIYqhrHAeeTCbOxl1crUkhqKeyO1f-TfkJ1Jyf7H90CDbZ5gG_MSittSlsPN3Ys4oUpMlxvGn-L4gQ7eFyLtq8vCPXhG3uU6F4rS4tpBa-zV1Strz1an5VjefZyt60pQb8njW811YOcTHfkZ0oBk-yxKFEDsKVK3A-mHruEIwv2ougQIfLqpFUI1sfki2LWxyFbQ0EO3370fOAVxxlKEA',
  'Amber Kumkumadi bottle dripping golden oil among saffron strands and marigold petals.',
  2,
  'Ancient Rituals. Thoughtfully Reimagined.'
),
(
  'a0000000-0000-4000-8000-000000000003',
  'hair-lip',
  'Hair & Lip Care',
  'Follicular & Barrier',
  'Handcrafted nourishing scalp elixirs steeped with Bhringraj, cold-pressed black sesame, and deeply soothing organic rosehip lip salves.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuAbezpqbR7G036oIsEWVm16w0qAcHKBCZDpGrlhdgOo9PaYqMC33Kzek5tWIWr0RFzoDgN7goVihjzROaFjisHUHW7hDB0pQYxaYT9AwE79Eat5RNzqcC5fYHFIeWZ_Ye8CtVGF1gT3XJ4kkJRrSVmzTdTmE_iPo1Pckk4yt2XgZmLNKYu63HyF10edxYOU-0xy8JgILrKkksjcSnPjFTiN_XWurFPzdt0gICdX4JXZ',
  'Botanical hair oil bottles, amla, and a lip salve jar on a travertine slab.',
  3,
  'Nature''s Care, From Root to Smile.'
);

insert into public.products (
  id, collection_id, slug, name, ritual, latin, badge, badge_tone, price_cents, stock,
  summary, description, image_url, image_alt, published, sort_order
) values
(
  'b0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000002',
  'kumkumadi-face-oil',
  'Kumkumadi Face Oil',
  'skincare',
  'Crocus Sativus • 30ml',
  'Batch No. 04 / 40',
  'primary',
  6800,
  40,
  'Classical golden nectar slow-infused with 16 sacred Himalayan herbs, red saffron, and lotus blossom for luminous cellular clarity.',
  'Classical golden nectar slow-infused with 16 sacred Himalayan herbs, red saffron, and lotus blossom for luminous cellular clarity. Warm two drops between the palms and press them over damp skin at night. Each batch is forty bottles.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDZUwAfWRVn-AzItCuJWuRU3B1gMPXXPP6sT-vadK_YWBRS-bKX0mZYRDJJLctO93cdz5UQEkUM9wTMvbSfehdZgNjmIG4iuPpWuMCr4scEnPYYCVUTWJHtAy3sRmbkf606Ot5GKzgHqA2ZWj05rcs-YC8NnlMWjiMWH3ig9hzuig6LdqHcpLbe8KDlALmf9RGQE9hXjnVBKLuJ5UkOOOctimAiDRd4AuZMHSyNgIC1',
  'Amber dropper bottle of Kumkumadi oil on travertine with saffron threads and marigold petals.',
  true,
  1
),
(
  'b0000000-0000-4000-8000-000000000002',
  'a0000000-0000-4000-8000-000000000002',
  'traditional-herbal-ubtan',
  'Traditional Herbal Ubtan',
  'skincare',
  'Chandan & Turmeric',
  'Pure Powder • 100g',
  'secondary',
  4400,
  40,
  'Coarsely crushed therapeutic grains, red sandalwood, vetiver root, and sun-cured kasturi manjal for non-stripping dermal renewal.',
  'Coarsely crushed therapeutic grains, red sandalwood, vetiver root, and sun-cured kasturi manjal for non-stripping dermal renewal. Stir a spoon into warm water or milk and massage it over the skin, then rinse.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuBSZ2TMXCfjLi6Cd-MAuA8hweda33BAtSuJWZ0jYwdn8Ttk35Svb0kGYP6Ea_c0Fw0TL3imfxbJGA0FHpiitOzEi1n5MvV7fIM-VIH4nhqraYfi4MQ_SrxCsFwEMl8PZxK41e14-_gJWV7dH_OBKbhcArR_cz2c1yLT8Viu3RsBveDr-DYldUvW_Ghh9bITzrrqb7SZnn6BnT5Nu3eVUyRuWijz4AQCLFojlN8lmYnv',
  'Stone jar of herbal ubtan beside a clay bowl of paste, basil leaves, and turmeric roots.',
  true,
  2
),
(
  'b0000000-0000-4000-8000-000000000003',
  'a0000000-0000-4000-8000-000000000003',
  'botanical-scalp-hair-oil',
  'Botanical Scalp Hair Oil',
  'skincare',
  'Eclipta Alba',
  'Cold-Pressed • 100ml',
  'primary',
  5200,
  40,
  'A restorative head massage oil steeped with false daisy (Bhringraj), Indian gooseberry (Amla), and black sesame for dense follicular resilience.',
  'A restorative head massage oil steeped with false daisy (Bhringraj), Indian gooseberry (Amla), and black sesame for dense follicular resilience. Warm the bottle in the palms and work the oil into the scalp. Leave it on, then wash.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDqMX5pN1QQSCNhr0LZxaHfUaLVx-H_jvsCLAwh68M_k-lE6f91lFISKWrzKMlW455VSwKvlvJaETl3GmwUOCrxASaMgY8x33X22oGogoMs3K3JDMM9C4bpFMQAW20Odrc636g04PUhjeUNw8Te0PBdAC_aNp-IdKtED_9c-IaSmQIDsCRZjegDIdhouAAZnmf4vzlGXkq7tB93JpTDiv9P5fMY7lMGaKOwCbKNepO5',
  'Dark amber herbal oil bottle on linen beside mint leaves and a wooden comb.',
  true,
  3
),
(
  'b0000000-0000-4000-8000-000000000004',
  'a0000000-0000-4000-8000-000000000001',
  'mindful-herbal-tea',
  'Mindful Herbal Tea',
  'teas',
  'Ocimum Sanctum',
  'Whole Leaf • 75g',
  'tertiary',
  3200,
  40,
  'A grounding twilight elixir combining three varieties of mountain tulsi, German chamomile, and green cardamom pods for meditative decompression.',
  'A grounding twilight elixir combining three varieties of mountain tulsi, German chamomile, and green cardamom pods for meditative decompression. Steep one spoon in just-boiled water for six minutes. Drink it warm.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuCKBBBRqn5JcmW1A4-4jJLkQIxs77OcAvXLkZirXF22m6NZ_GXnS4_XiFBVAFvJxL0Hyy0jaQL8ImaGuKP_g9UZm6jXGepuNc0sDRN14pluzWAIrL1AYWbQIeva2t5XSRgtx7gd-U9C6VL7h-eTfuGHg2nINaX4CHLwtQAO1M4ASfRNGBxlhmbZP7KplpU9YSCn67ylUM1E7sf1-x_Rg1EK3kW1gSx_X4P4Uha1FtkR',
  'Apothecary jar of loose herbal tea beside a brass strainer and a steaming ceramic cup.',
  true,
  4
),
(
  'b0000000-0000-4000-8000-000000000005',
  'a0000000-0000-4000-8000-000000000001',
  'digestive-herbal-tea',
  'Digestive Herbal Tea',
  'teas',
  'Foeniculum Vulgare',
  'Whole Seed • 80g',
  'secondary',
  3000,
  40,
  'Post-prandial botanical soothing with sweet fennel, roasted carom seeds (ajwain), dried sun-cured ginger, and spearmint leaves.',
  'Post-prandial botanical soothing with sweet fennel, roasted carom seeds (ajwain), dried sun-cured ginger, and spearmint leaves. Steep after a meal for eight minutes and sip while it is still warm.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuA_85LerUBCnm5N8QLQqyniM0frTcWToGINfJC4FVTpAMvzw4cAFpCdjbhHM83G5VKlHCz5almPhAp_U-yNYIPaa2YngQfUCNS3xmDkBLju_S-is8DBnX40y5HhN2w1z0r57Ns3sboxJOAlm6IEdXdfVRlCw62m2j25NNA0_vOhsZ0zqBfTthuZKmX52qxnCKtiGGMQmiauPYSDgcouVEK4aUmBDBaYkYRsvKhwW_q8',
  'Ceramic bowl of toasted fennel, ajwain, dried ginger, and wild mint on handmade paper.',
  true,
  5
),
(
  'b0000000-0000-4000-8000-000000000006',
  'a0000000-0000-4000-8000-000000000003',
  'botanical-rosehip-lip-oil',
  'Botanical Rosehip Lip Oil',
  'skincare',
  'Rosa Damascena',
  'Cold Infusion • 12ml',
  'tertiary',
  2600,
  40,
  'A silken glossing balm formulated with unrefined rosehip oil, grass-fed golden cultured ghee, and steam-distilled damask rose essence.',
  'A silken glossing balm formulated with unrefined rosehip oil, grass-fed golden cultured ghee, and steam-distilled damask rose essence. Sweep a drop across the lips in the morning and again before bed.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuCHyECW91g00tuyIFvNS1j1dCh5SUhtnT1CxezALZhdEPmKJoMO-ut9ebSDs3GNhLFGU5oPAAzHZ0k6WdNxlrlU_3XuFxWIZHHCiOff-tS3GJxMm8MshWfUG06c_XVFHEoDSQYR5nR5KVi4dX5ccNWV-FjOg8_muH89SJHSQOytqkuICQMePvGP2BNl6jPPbIUK2nVilKah5bh_2wnmbDw7ELiQBcMzl5hKDtBHymNS',
  'Small glass lip elixir roller beside dried damask rose petals on warm sandstone.',
  true,
  6
),
(
  -- Unpublished fixture for cache-leak proofs (admin RLS can see; anon / public cache must not).
  'cace0000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000002',
  'cache-leak-proof-draft-oil',
  'CACHE LEAK PROOF Draft Oil',
  'skincare',
  'Proofus Draftus',
  'Draft',
  'primary',
  99900,
  7,
  'Unpublished fixture for cache leak proof — must never appear on the public storefront.',
  'Unpublished fixture for cache leak proof — must never appear on the public storefront.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDZUwAfWRVn-AzItCuJWuRU3B1gMPXXPP6sT-vadK_YWBRS-bKX0mZYRDJJLctO93cdz5UQEkUM9wTMvbSfehdZgNjmIG4iuPpWuMCr4scEnPYYCVUTWJHtAy3sRmbkf606Ot5GKzgHqA2ZWj05rcs-YC8NnlMWjiMWH3ig9hzuig6LdqHcpLbe8KDlALmf9RGQE9hXjnVBKLuJ5UkOOOctimAiDRd4AuZMHSyNgIC1',
  'Draft fixture image',
  false,
  99
);

-- PDP gallery, vessel options, ritual steps, and results panel from the Stitch Kumkumadi detail screen.
-- Variant prices are dummy display values; cart and stock stay on products.

update public.products
set
  ritual_steps = '{
    "title": "The Evening Radiance Ritual",
    "intro": "Transform your skincare routine into an intentional sensory meditation for restorative sleep and luminous dawn awakening.",
    "steps": [
      {
        "number": "1",
        "title": "Awaken the Canvas",
        "body": "Generously mist your face and decolletage with chilled Ruby Hibiscus Floral Mist or steam with a damp warm towel. Botanical face oils penetrate three times deeper when applied to a damp humectant-primed surface."
      },
      {
        "number": "2",
        "title": "Warm the Sacred Nectar",
        "body": "Dispense precisely 3 to 4 drops into the hollow of your palm. Gently rub palms together for five seconds. The kinetic heat activates the saffron''s volatile terpenes and releases the grounding Mysore sandalwood notes."
      },
      {
        "number": "3",
        "title": "Marma Point Acupressure",
        "body": "Press palms firmly into cheeks, forehead, and throat. Using the pads of your ring fingers, massage in sweeping upward motions across the jawline toward the temples, stimulating the Apana lymph nodes for deep drainage."
      },
      {
        "number": "4",
        "title": "Rest in Luminous Ojas",
        "body": "Cup your hands over your nose and take three long, diaphragmatic breaths. Allow the bio-lipids to regenerate your lipid matrix uninterrupted while you sleep. Awaken to replenished, luminous clarity."
      }
    ]
  }'::jsonb,
  results_panel = '{
    "eyebrow": "Documented Efficacy",
    "title": "Observed Over 28 Lunar Days",
    "intro": "Clinical sensory study conducted with 84 diverse ritualists practicing daily evening application over one full skin-turnover cycle.",
    "attribution": "Independent Third-Party Dermatological Panel",
    "stats": [
      {
        "value": "96%",
        "body": "Noticed visibly luminous, lit-from-within complexion and healthy tone within 7 days."
      },
      {
        "value": "94%",
        "body": "Reported measurable reduction in post-inflammatory acne pigmentation and dark sun spots."
      },
      {
        "value": "98%",
        "body": "Confirmed their moisture barrier felt deeply cushioned and supple without residual greasiness."
      },
      {
        "value": "100%",
        "body": "Experienced zero pore congestion, non-comedogenic tolerance, and zero inflammatory flare-ups."
      }
    ]
  }'::jsonb
where id = 'b0000000-0000-4000-8000-000000000001';

insert into public.product_images (id, product_id, url, alt, sort_order) values
(
  'c0000000-0000-4000-8000-000000000001',
  'b0000000-0000-4000-8000-000000000001',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDJWyELEuUBnkiBV6U22VfFGOtPhF_dQUF8NLityJ00QXtxPzGEZMQjlO49wO0U2wA6d5_9Y0yaEyf_4_WWXk5qUPp_9vIKRAv37PVFGa_IEckFdXULDOdpf3772UzyoK27PKBQZKtn1bgTBQObYAzZNNHobpfhdOsOFVMAnCxQEZ2hzp9jJ09C3RCy9Cy1JRicNpgp-r2zUmDOX-X7vI39tdEPAdVzPDocTBzvGGKz',
  'Kumkumadi Miracle Face Elixir in handcrafted amber vessel',
  1
),
(
  'c0000000-0000-4000-8000-000000000002',
  'b0000000-0000-4000-8000-000000000001',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuAz6vy8XDs-GvkZIdlqF3a_2p51pVqZCYpTB11w2L_hRt_RQIyrDuoGqF32asGRGM6InheBjM_lyEyPjT211AhRev-vejNfu6LWlMrB0Sgbjs2pDFNGKWGeUR0PEHiMcZdYza6QbSVAdf28PAENsMn-ZkGfO1BsYJlp1-Cw-8O4iAhn7QQmm1zOjZgiuk8hO6sX-es-LvOxqCosC3lgJYARgwOXBDWvbeLXwWXedQW_',
  'Dropper pipette viscosity',
  2
),
(
  'c0000000-0000-4000-8000-000000000003',
  'b0000000-0000-4000-8000-000000000001',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuCn_LTeqGidVIcCQwQrNj25jPfWW3Jl3NWiCEy7acTm5OIlPiGlp12mupImONJdo7IQixVzPo97fsEfwyliHu4afRJQ9OiiRwvJPr3_kQ58O7qK7Lo5IwWP6kOyRN4YAKTfDiEbxcfVBGJvuN99vNfzSdqamgkSOETyFoQXl_f5jc4SKaZBzPcY9wbagR3CMeGTxAmV1OJ-vj2qJBgRitk-YNwDugd9rpK-aGXxWYrm',
  'Artisanal mortar slow maceration',
  3
),
(
  'c0000000-0000-4000-8000-000000000004',
  'b0000000-0000-4000-8000-000000000001',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuB7UCcau2nXSHUlwf93IhUTGQNPyQil-lCzj6DPz3Wh81Cr5Bd8WYwSuDZNYELZDotEm6QJLVObjavqSAynEvtSZOmFa10q09U2b9_SceieV78v6RkCxofjzcJFK7oME_uD0JGuhkWv9JyEhxDz63MsGPMBCBn58a987sBtst27EwL2rJd5tcQma95X-B5E9xiAK1NJf9Pu49Yyi7esUfdeR8FTK2Mx5XZdvVsaXNr1',
  'Ritual application on high cheekbone',
  4
),
(
  'c0000000-0000-4000-8000-000000000005',
  'b0000000-0000-4000-8000-000000000001',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuCvLM_yE7_iADW5POnsoHUSYIEJUf9ktDjTvqp54fJc3gtcRq9C8XkNAzWsIBXw36_WGYPTyoscSt40mFwv4D_EBg1qw-scpk1o4yCGTGHYEgQdeDGTxdMd6oJzq9vFbyTDrmJi3cOCe6DyoAg_82gVWLoiWGFf98ptu8Z4cSMZBQLyF5T2Xj6-vtEC-FTy0UG2gHhb-YTA_oPWjXj5XWtv27JwIK9i_nAtxBlzKjm4',
  'Unboxing artisanal gift packaging',
  5
);

insert into public.product_variants (id, product_id, label, price_cents, sku, sort_order, active) values
(
  'd0000000-0000-4000-8000-000000000001',
  'b0000000-0000-4000-8000-000000000001',
  '10 ml / 0.3 fl oz',
  3600,
  'KK-10',
  1,
  true
),
(
  'd0000000-0000-4000-8000-000000000002',
  'b0000000-0000-4000-8000-000000000001',
  '30 ml / 1.0 fl oz — Most Cherished',
  8800,
  'KK-30',
  2,
  true
),
(
  'd0000000-0000-4000-8000-000000000003',
  'b0000000-0000-4000-8000-000000000001',
  '50 ml / 1.7 fl oz',
  13200,
  'KK-50',
  3,
  true
);

insert into public.botanicals (origin, name, latin, body, icon, sort_order) values
('Kashmir Valley', 'Saffron', 'Crocus sativus', 'Hand-plucked at dawn. Concentrated in crocin and safranal for rapid hyperpigmentation alleviation and radiant cell regeneration.', 'local_florist', 1),
('Mysore Highlands', 'Sandalwood', 'Santalum album', 'Aged heartwood ground into cooling micro-powders. Renowned for Pitta pacification, sebum balance, and meditative skin composure.', 'forest', 2),
('Uttarakhand Foothills', 'Holy Tulsi', 'Ocimum tenuiflorum', 'The revered Queen of Herbs. An adaptogenic botanical shield neutralizing environmental oxidative stress and regulating cortisol response.', 'energy_savings_leaf', 3),
('Pushkar Gardens', 'Damask Rose', 'Rosa damascena', 'Steam hydro-distilled in traditional deg-bhapka copper alembics to preserve all aromatic water-soluble micro-nutrients.', 'spa', 4),
('Wayanad Forest', 'Wild Turmeric', 'Curcuma aromatica', 'Non-staining wild jungle rhizome, sun-dried on coir mats and stone-ground to provide natural anti-inflammatory illumination.', 'grain', 5),
('Vindhya Range', 'Amla', 'Phyllanthus emblica', 'The prime Rasayana of Ayurveda. Wild forest-foraged fruit with tannin-bound vitamin C for cellular vitality and dense hair follicles.', 'nutrition', 6);

insert into public.craft_steps (step_number, title, body, icon, label, sort_order) values
('01', 'Carefully Selected Ingredients', 'Single-origin Kashmiri saffron (Mongra grade), mountain-harvested holy tulsi, and hand-pulverized Kasturi turmeric sourced directly from regenerative biodynamic farms.', 'potted_plant', 'Ethical Foraging', 1),
('02', 'Traditional Preparation Methods', 'Slow herbal decoction over low embers, stone mortar-and-pestle grinding, and three-week cold maceration in heavy brass vessels preserve volatile flavonoids.', 'science', 'Zero Chemical Heat', 2),
('03', 'Small-Batch Crafting', 'Strictly limited to 40 individually hand-filled vessels per run. Hand-signed batch certificates guarantee the active bio-potency of each living preparation.', 'counter_4', 'Batch Cap 40 Units', 3),
('04', 'Thoughtfully Packaged', 'Encased in ultraviolet-filtering European amber apothecary glass, non-toxic soy-ink stone paper, and sealed with traditional bee-friendly botanical wax.', 'recycling', 'Zero Plastic Waste', 4);

insert into public.editorial_pages (slug, kicker, title, subtitle, body, image_url, image_alt, extra) values
(
  'home-hero',
  '',
  'Nature''s Wisdom.',
  '',
  'Discover thoughtfully handcrafted herbal teas, traditional skincare, and botanical rituals inspired by generations of time-honored Ayurvedic reverence.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuBisj11geeD-wcI9zqRV9jPg0zCDfPIqDX50Xo3fhDl1ohdVspS1zHf5ouDf0WDnyn6RqJMvUntn05peYX-wTEn4Eu7DxiioeO0IFdVZ3sV8xk7IBX7sV8rk4EoqlM48JkdEejcuYLmHq0nkyjO90ZOF_GBgD5UHDGNaub-Olz42A6JB9Wb-BLw-okFv3EjsZCapeZCMHeh9KSg39IgrFtpL_YCrbBiubinrAX6hY9T',
  'Amber glass dropper bottles, herbal ubtan, brass scoop, tulsi, and damask rose on a sunlit stone windowsill.',
  $eh${
    "provenance": "Apothecary Reserve • Harvest No. 04",
    "homegrown": "100% Homegrown",
    "titleAccent": "Crafted with Love.",
    "primaryCta": "Explore Our Collection",
    "secondaryCta": "Our Living Heritage",
    "notes": [
      {"icon": "verified", "label": "Micro-Batches of 40"},
      {"icon": "eco", "label": "Raw Whole Botanicals"},
      {"icon": "cloud_download", "label": "21-Day Slow Maceration", "hideOnSmall": true}
    ],
    "badgeTitle": "Hand-Poured in Kerala",
    "badgeBody": "Fresh botanical oils infused in seasonal lunar cycles."
  }$eh$::jsonb
),
(
  'home-philosophy',
  'The Philosophy',
  'Rooted in Tradition.',
  '',
  'We don''t believe in rushing nature. Industrial cosmetics demand sterile shelf lives and high-temperature flash pasteurization that depletes raw botanicals. At Earthhitta, remedies are prepared in deliberate, micro-batches of strictly forty bottles—honoring centuries of Vedic alchemy and unhurried natural rhythms.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuCZxxcAPPcT3I4igUd8uuVMlyAWS1i-i9RLdVA9CVvCWLPVPMcugRJPkzHgl6Q3_klJZRj-mlv7EQqI05SmM41g0dFwvW1WgvB30GT2eBT2iz51FTFNRSo6M7w2wrr1-YZVXwYOUW-w-UUx5Ze_LP_ZnuCB-U03r7PZI4lqtPV5PFhdSq2_vbCDZ_UU8vGL5YI7twWpBNaoLVXsfoJbwCkCvtNMmRS8BFBrWMP9P-Og',
  'Clay tea bowl of chamomile, cardamom, cinnamon, and hibiscus on sunlit stone beside a corked apothecary jar.',
  $eh${
    "titleAccent": "Made with Intention.",
    "quote": "When you touch a plant with patience, it gives back its life force entirely. That is the soul of true apothecary.",
    "founder": "Anita Bhalla",
    "role": "Founder",
    "stat": "100%",
    "statLabel": "Cold-Infused Whole Plants"
  }$eh$::jsonb
),
(
  'home-collections',
  'Formulation Portfolios',
  'Shop by Curated Ritual',
  '',
  'Explore three pillars of daily restoration: cellular facial elixirs, internal grounding infusions, and nutritive body balms.',
  null,
  '',
  '{}'::jsonb
),
(
  'home-craft',
  'Artisanal Method',
  'Small Batches. Thoughtful Hands. Natural Rituals.',
  '',
  'Every remedy passes through a four-stage process dictated by solar alignment, gentle human touch, and unhurried extraction.',
  null,
  '',
  '{}'::jsonb
),
(
  'home-dispensary',
  'Apothecary Dispensary',
  'Formulations of the Season',
  '',
  '',
  null,
  '',
  '{}'::jsonb
),
(
  'home-botanicals',
  'Single-Origin Terroir',
  'Nature, In Its Most Thoughtful Form',
  '',
  'We source directly from micro-growers who practice ancient agrarian stewardship without synthetic chemicals, artificial accelerators, or monoculture harm.',
  null,
  '',
  '{}'::jsonb
),
(
  'home-reflections',
  'Sensory Reflections',
  'Honest Words from Our Patrons',
  '',
  '',
  null,
  '',
  '{}'::jsonb
),
(
  'home-journal',
  'Botanical Journal',
  'Readings on Rhythmic Living',
  '',
  '',
  null,
  '',
  '{}'::jsonb
),
(
  'story',
  'Our Story',
  'A living apothecary',
  'Prepared in Kerala, rooted in the Western Ghats and the Himalayas.',
  'Earthhitta keeps each preparation to forty vessels. The work is cold infusion, stone grinding, and slow decoction, not a factory line.

Anita Bhalla founded the apothecary to keep that pace. The shop publishes the formulations, the harvest notes, and the journal from this workshop. Orders leave only after a person asks for them.

The batch number on a bottle is the run it came from. When a run sells through, the next one starts from the same recipe and a new stock count.',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuCZxxcAPPcT3I4igUd8uuVMlyAWS1i-i9RLdVA9CVvCWLPVPMcugRJPkzHgl6Q3_klJZRj-mlv7EQqI05SmM41g0dFwvW1WgvB30GT2eBT2iz51FTFNRSo6M7w2wrr1-YZVXwYOUW-w-UUx5Ze_LP_ZnuCB-U03r7PZI4lqtPV5PFhdSq2_vbCDZ_UU8vGL5YI7twWpBNaoLVXsfoJbwCkCvtNMmRS8BFBrWMP9P-Og',
  'Clay tea bowl of chamomile, cardamom, cinnamon, and hibiscus on sunlit stone beside a corked apothecary jar.',
  '{}'::jsonb
),
(
  'ingredients',
  'Materia Medica',
  'The Living Pharmacopoeia: Sacred Botanicals of the Subcontinent.',
  'Materia Medica • Vol. VII • 32 Sacred Species Documented',
  'We do not formulate with isolated lab isolates or synthetic facsimiles. Every drop of Earthhitta begins with wild-foraged and biodynamically tended plants harvested at peak energetic potency across the biodiverse microclimates of India.',
  null,
  '',
  '{}'::jsonb
),
(
  'shipping',
  'Care',
  'Shipping and returns',
  '',
  'Delivery is calculated from the shop settings at checkout. Orders at or above the free-shipping threshold ship without a delivery charge. Orders below it pay the delivery amount stored for the shop.

A placed order can be cancelled before it is fulfilled. Cancelling returns the bottles to stock. Fulfilled orders are not returned through this desk. Write to the sanctuary list if a bottle arrives damaged.',
  null,
  '',
  '{}'::jsonb
),
(
  'privacy',
  'Care',
  'Privacy',
  '',
  'The shop stores the name and email on your account, the address on each order, and the email you give the sanctuary list. Staff with the admin role can read those records to fulfill an order or answer a note.

Passwords stay with the authentication service. The shop application does not keep a service-role key in the browser.',
  null,
  '',
  '{}'::jsonb
),
(
  'terms',
  'Care',
  'Terms of ritual',
  '',
  'Placing an order reserves the formulations in your bag at the price shown then. The order record keeps that price. Later edits to the catalog do not change an order already placed.

These preparations are botanical goods, not a medical treatment. Read the plant list on the formulation before you use it.',
  null,
  '',
  '{}'::jsonb
),
(
  'faq',
  'Care',
  'Questions',
  '',
  'How do I change a bag? Open the bag, set the quantity, or remove the line. The shop will refuse a quantity the batch cannot fill.

When is an order final? After a staff member marks it fulfilled. Before that, you can cancel it from the order page.

Where do reviews come from? From people who ordered that formulation and wrote one. The home page does not invent patrons.',
  null,
  '',
  '{}'::jsonb
);

insert into public.journal_posts (
  slug, category, title, excerpt, body, read_minutes, image_url, image_alt, published, published_at, author
) values
(
  'slow-evening-tea',
  'Tea Rituals',
  'The Art of Slow Evening Tea: Calming Vata at Dusk',
  'How the simple sensory deliberate act of steeping loose holy tulsi and crushed cardamom creates an energetic barrier against modern hyper-connectivity.',
  'Set the water before you open anything else. The point of an evening cup is the wait, not the caffeine you are trying to avoid.

Mindful Herbal Tea is tulsi, chamomile, and cardamom. Six minutes is long enough for the leaf to open. Drink it while it is still warm, and leave the next cup for tomorrow.

The workshop writes these notes when a harvest changes the cup. The essay stays up only while it is marked published.',
  5,
  'https://lh3.googleusercontent.com/aida-public/AB6AXuAH4Lf-W099msbQATOepjb2uQvbkA7UPxxbIxoh1pmlAsuUn62WBVFU5qEFoXSNwoG-m6JNFNLzqIAnEu3l8vIG69cj4iixf3PSirLUhtBwdL2MyM1jAVbyp0OotVkMyahcHHMvFbHKkwSoBn87NSvePuE7aDebZstyT9v3VcoHbLu9pa8CewEGS99nBZeBNJkyGyWcybUXtM9MyUJwG5PQ5LaLGa-ugJ4jmspTya79',
  'Steaming amber tea beside an open book, sage, and dried chamomile in afternoon light.',
  true,
  -- Home teasers order by published_at desc; these three match the Stitch flagship journal strip.
  now() - interval '1 day',
  'Vaidya Rameshwar Shastri'
),
(
  'micro-batches',
  'Formulation Science',
  'Why Micro-Batches Matter for Active Botanicals',
  'Industrial cosmetics degrade bio-actives with ultra-high temperatures. Discover why slow cold infusions in amber glass hold the living force of herbs.',
  'A forty-bottle run is a ceiling, not a slogan. Once the vessels are filled, that infusion is done. The next saffron threads are a new batch with a new count on the shelf.

Heat is the thing we refuse. Cold maceration takes weeks. It is also why a bottle is dated and why stock on the product page is the number still in the crate, not a picture of a full shelf.

When the count hits zero, the add-to-bag action stops. The page stays up so you can read what the batch was.',
  7,
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDFD7P3bW_sE1g38jnxKHJR8DcwF_oJXeaNVfgyqsZDeweDBiHxupgxpxk45qYyvMJx1u8XWOsDjvNYwFbFD7fNx_HNJqdF0evZl0XjjsQh9tZaOI1uJrmvevLE5RlphIBtlnrsn0YyeNi9kLeUX-ZQnZW4KJf2blNMwDTR8PZCcU3WMemUvEZV_oDAsCOm9c52c9VpmyO4phOY0PyDSKWYDjhc1RTqUvTGzJfikWq6',
  'Hand-labeled apothecary bottles on a wooden shelf with dried flowers in ceramic vases.',
  true,
  now() - interval '2 days',
  'Acharya V. K. Namboodiri'
),
(
  'abhyanga',
  'Daily Dinacharya',
  'Abhyanga: The Ancient Practice of Warm Self-Oil Massage',
  'A somatic step-by-step guide to pacifying the nervous system, draining the lymphatic system, and feeding the skin with warm botanical sesame oil.',
  'Warm the oil until it feels like bath water, not a pan. Start at the scalp, then the joints, then the long bones. Twenty minutes is enough.

Botanical Scalp Hair Oil is the workshop''s version of that massage for the head: bhringraj, amla, and black sesame. Use it before a wash, not as a leave-in styling oil.

If your skin stings, wash it off. The plant list is on the formulation page for a reason.',
  6,
  'https://lh3.googleusercontent.com/aida-public/AB6AXuBkEZD50Bzt08rDGlE-NcESRfXBDzWfLhLykuaWXXRuolbqsTjuON8EvYZHPPNOM6SWG5LWrZnwLU6YplNFOUyVwpxnfvvO129yABbHWdfVv3ax9Y3VXswMaiBeqO3aI-qAB3NzMWdPmvbU1IK_Cn8I02g32oR7K_HA6aC7WuVYAOWe-NR0wz58Qr5v7TROERGfUixig5NFQdK1m8WWPL7uuvtTGkMe1PmDKDcsGohw',
  'Warm golden oil in a bronze bowl surrounded by marigold flowers and sesame seeds.',
  true,
  now() - interval '3 days',
  'Anita Bhalla'
),
(
  'slowing-down',
  'Daily Dinacharya',
  'The Beauty of Slowing Down',
  'A short note on keeping one unhurried hour in a day that otherwise runs on notifications.',
  'Slowing down is not a longer to-do list with softer lighting. It is one sequence you do not speed up: boil, steep, pour, sit.

The journal is where the workshop writes that down. This essay is the one the Stitch article screen names. The words live in the database, and an unpublished draft does not appear on the public list.

If you want the cup that goes with the hour, it is Mindful Herbal Tea. If you want the stock, look at the formulation page. This essay does not invent a number.',
  4,
  'https://lh3.googleusercontent.com/aida-public/AB6AXuAH4Lf-W099msbQATOepjb2uQvbkA7UPxxbIxoh1pmlAsuUn62WBVFU5qEFoXSNwoG-m6JNFNLzqIAnEu3l8vIG69cj4iixf3PSirLUhtBwdL2MyM1jAVbyp0OotVkMyahcHHMvFbHKkwSoBn87NSvePuE7aDebZstyT9v3VcoHbLu9pa8CewEGS99nBZeBNJkyGyWcybUXtM9MyUJwG5PQ5LaLGa-ugJ4jmspTya79',
  'Steaming amber tea beside an open book, sage, and dried chamomile in afternoon light.',
  true,
  -- Older than the three flagship teasers so home shows Slow Evening Tea, Micro-Batches, Abhyanga first.
  now() - interval '10 days',
  'Vaidya Rameshwar Shastri'
),
(
  -- Unpublished fixture for cache-leak proofs (admin RLS can see; anon / public cache must not).
  'cache-leak-proof-draft-essay',
  'Proof',
  'CACHE LEAK PROOF Draft Essay',
  'Unpublished journal fixture for cache leak proof.',
  'Unpublished journal fixture for cache leak proof — must never appear on the public journal.',
  1,
  'https://lh3.googleusercontent.com/aida-public/AB6AXuAH4Lf-W099msbQATOepjb2uQvbkA7UPxxbIxoh1pmlAsuUn62WBVFU5qEFoXSNwoG-m6JNFNLzqIAnEu3l8vIG69cj4iixf3PSirLUhtBwdL2MyM1jAVbyp0OotVkMyahcHHMvFbHKkwSoBn87NSvePuE7aDebZstyT9v3VcoHbLu9pa8CewEGS99nBZeBNJkyGyWcybUXtM9MyUJwG5PQ5LaLGa-ugJ4jmspTya79',
  'Draft essay fixture',
  false,
  null,
  'Proof Desk'
);

insert into public.seo_entries (path, title, description) values
('/', 'EARTHHITTA — Botanical Apothecary', 'Handcrafted herbal teas, traditional skincare, and botanical rituals from the Western Ghats and Himalayas.'),
('/shop', 'Shop all formulations — EARTHHITTA', 'Every published Earthhitta formulation currently in the apothecary.'),
('/story', 'Our story — EARTHHITTA', 'How the Earthhitta workshop keeps each preparation to a batch of forty.'),
('/ingredients', 'Ingredients — EARTHHITTA', 'The plants Earthhitta returns to, named by the places they are grown.'),
('/journal', 'Botanical journal — EARTHHITTA', 'Notes from the workshop on tea, oil, and unhurried days.'),
('/cart', 'Your bag — EARTHHITTA', 'Formulations waiting in your Earthhitta bag.'),
('/checkout', 'Checkout — EARTHHITTA', 'Delivery details for your Earthhitta order.'),
('/search', 'Search — EARTHHITTA', 'Search published formulations and journal essays.');
