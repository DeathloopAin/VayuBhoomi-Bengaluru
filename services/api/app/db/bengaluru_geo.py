"""
Real-world-inspired Bengaluru Lakes & Arterial Traffic/Emission Corridors
used to enrich both the 3D MapLibre vector view and the offline isometric twin.
"""

BENGALURU_LAKES = [
    {"name": "Bellandur Lake", "lat": 12.936, "lng": 77.674, "area_acres": 890, "rx": 0.015, "ry": 0.008},
    {"name": "Varthur Lake", "lat": 12.942, "lng": 77.737, "area_acres": 445, "rx": 0.010, "ry": 0.007},
    {"name": "Hebbal Lake", "lat": 13.046, "lng": 77.586, "area_acres": 150, "rx": 0.007, "ry": 0.005},
    {"name": "Ulsoor Lake", "lat": 12.982, "lng": 77.620, "area_acres": 123, "rx": 0.006, "ry": 0.005},
    {"name": "Madiwala Lake", "lat": 12.905, "lng": 77.619, "area_acres": 282, "rx": 0.008, "ry": 0.006},
    {"name": "Agara Lake", "lat": 12.922, "lng": 77.641, "area_acres": 98, "rx": 0.005, "ry": 0.004},
    {"name": "Sankey Tank", "lat": 13.010, "lng": 77.574, "area_acres": 37, "rx": 0.004, "ry": 0.003},
    {"name": "Jakkur Lake", "lat": 13.084, "lng": 77.606, "area_acres": 160, "rx": 0.007, "ry": 0.005},
    {"name": "Yelahanka Lake", "lat": 13.106, "lng": 77.590, "area_acres": 290, "rx": 0.009, "ry": 0.006},
]

# Major traffic/carbon arterial corridors (approximate [lng, lat] polylines)
BENGALURU_CORRIDORS = [
    {
        "name": "Outer Ring Road (ORR IT Corridor)",
        "intensity": "critical",
        "coords": [
            [77.597, 13.043], [77.638, 13.028], [77.672, 13.005],
            [77.698, 12.976], [77.701, 12.952], [77.678, 12.924],
            [77.646, 12.914], [77.622, 12.917], [77.596, 12.916],
            [77.558, 12.925], [77.530, 12.955], [77.528, 12.990],
            [77.542, 13.025], [77.597, 13.043],
        ],
    },
    {
        "name": "Hosur Road (NH-44 South)",
        "intensity": "critical",
        "coords": [[77.596, 12.950], [77.614, 12.930], [77.623, 12.917], [77.636, 12.885], [77.660, 12.845]],
    },
    {
        "name": "Ballari Road (Airport Highway)",
        "intensity": "high",
        "coords": [[77.588, 12.988], [77.585, 13.015], [77.597, 13.043], [77.598, 13.079], [77.616, 13.120]],
    },
    {
        "name": "Old Madras Road (NH-75 East)",
        "intensity": "high",
        "coords": [[77.624, 12.980], [77.652, 12.990], [77.696, 13.006], [77.742, 13.015]],
    },
    {
        "name": "Mysore Road (West Gateway)",
        "intensity": "moderate",
        "coords": [[77.568, 12.962], [77.540, 12.950], [77.512, 12.930], [77.485, 12.907], [77.456, 12.884]],
    },
    {
        "name": "Tumkur Road (Peenya Freight Belt)",
        "intensity": "high",
        "coords": [[77.552, 13.002], [77.530, 13.025], [77.511, 13.046], [77.485, 13.066]],
    },
]
