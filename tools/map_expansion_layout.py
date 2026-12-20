"""Variable zones. Unchanged sites keep their original city/contact IDs."""
# A row may specify the historical marker number as its last value.
# New markers on a previously shipped zone start above the original slots.
NEW = {
    'MEX': {
        3: ('Nordosten', [
            ('Chihuahua','Chihuahua',-106.08,28.63,3), ('Monterrey','Nuevo León',-100.31,25.68,2),
            ('Torreón','Coahuila',-103.45,25.55,5), ('Sabinas','Coahuila',-101.12,27.85,6),
        ], [('Ciudad Juárez','Chihuahua',-106.48,31.72,4), ('Monclova','Coahuila',-101.42,26.91,2),
            ('Nuevo Laredo','Tamaulipas',-99.50,27.48,3)]),
        4: ('Nordwesten', [
            ('Tijuana','Baja California',-117.02,32.50), ('Hermosillo','Sonora',-110.96,29.07),
            ('Ensenada','Baja California',-116.60,31.87), ('Caborca','Sonora',-112.15,30.71),
        ], [('Mexicali','Baja California',-115.47,32.62), ('Puerto Peñasco','Sonora',-113.54,31.32),
            ('San Luis Río Colorado','Sonora',-114.78,32.45)]),
    },
    'JPN': {
        1: ('Westen und Süden', [
            ('Osaka','Osaka',135.50,34.69,1), ('Hiroshima','Hiroshima',132.46,34.39,2),
            ('Kochi','Kochi',133.53,33.56,3), ('Fukuoka','Fukuoka',130.40,33.59,'land-6-gebiet-4-stadt-1'),
        ], [('Okayama','Okayama',133.93,34.66,4), ('Matsuyama','Ehime',132.77,33.84,2),
            ('Naha','Okinawa',127.68,26.21,'land-6-gebiet-4-kontakt-3')]),
    },
    'USA': {
        2: ('Nördliche Mitte', [
            ('Denver','Colorado',-104.99,39.74,1), ('Duluth','Minnesota',-92.10,46.79,3),
            ('Omaha','Nebraska',-95.94,41.26,5), ('Minot','North Dakota',-101.29,48.23,6),
        ], [('Lincoln','Nebraska',-96.68,40.81,1), ('Rapid City','South Dakota',-103.23,44.08,2),
            ('Fargo','North Dakota',-96.79,46.88,4)]),
        3: ('Nordosten', [
            ('New York City','New York',-74.01,40.71,1), ('Burlington','Vermont',-73.21,44.48,4),
            ('Boston','Massachusetts',-71.06,42.36,5), ('Erie','Pennsylvania',-80.09,42.13,6),
        ], [('Pittsburgh','Pennsylvania',-80.00,40.44,1), ('Albany','New York',-73.76,42.65,4),
            ('Bangor','Maine',-68.78,44.80,5)]),
        4: ('Südliche Mitte', [
            ('Dallas','Texas',-96.80,32.78), ('Tulsa','Oklahoma',-95.99,36.15),
            ('Santa Fe','New Mexico',-105.94,35.69), ('Lake Charles','Louisiana',-93.22,30.23),
        ], [('Amarillo','Texas',-101.83,35.22), ('San Antonio','Texas',-98.49,29.42),
            ('Little Rock','Arkansas',-92.29,34.75)]),
        5: ('Südosten', [
            ('Atlanta','Georgia',-84.39,33.75), ('Asheville','North Carolina',-82.55,35.60),
            ('Miami','Florida',-80.19,25.76), ('Savannah','Georgia',-81.10,32.08),
        ], [('Knoxville','Tennessee',-83.92,35.96), ('Richmond','Virginia',-77.44,37.54),
            ('Tallahassee','Florida',-84.28,30.44)]),
    },
}

# Bounds are cartographic gameplay zones, not administrative borders.
# In these tuples: west, south, east, north.
RECTS = {
    'MEX': [(1, (-180,-90,180,19.7)), (2, (-180,19.7,180,25.5)),
            (3, (-109.5,25.5,180,90)), (4, (-180,25.5,-109.5,90))],
    'JPN': [(1, (-180,-90,180,35.15)), (2, (-180,35.15,180,37.45)),
            (3, (-180,37.45,180,90))],
    'USA': [(1, (-180,-90,-111.5,90)), (2, (-111.5,38,-91,90)),
            (3, (-91,38,180,90)), (4, (-111.5,-90,-91,38)), (5, (-91,-90,180,38))],
}

# Approximate hand-drawn territory boundaries, using longitude/latitude anchor
# points rather than administrative borders. Shared vertices form a partition.
FR_WEST = [
    (1.45, 54), (1.48, 50.20), (1.60, 49.72), (1.51, 49.34),
    (1.60, 48.82), (1.91, 48.56), (2.37, 48.48), (2.96, 48.55),
    (3.45, 48.59), (3.25, 48.20), (2.88, 47.20), (3.10, 46.74),
    (2.62, 46.53), (2.23, 46.27), (2.18, 45.94), (2.45, 45.59),
    (2.31, 45.27), (1.98, 44.92), (1.65, 44.97), (1.23, 44.43),
    (0.72, 44.13), (-0.05, 44.02), (-0.52, 43.46), (-1.12, 42.64), (-1.40, 39),
]
FR_EAST = [FR_WEST[11], (3.55, 46.44), (4.11, 46.29), (4.65, 46.30),
           (4.92, 46.00), (5.55, 46.02), (6.20, 46.17), (6.83, 46.14), (11, 46.23)]
ENG_SOUTH = [(-8, 51.62), (-2.82, 51.69), (-2.38, 51.85), (-1.95, 52.04),
             (-1.24, 52.04), (-0.76, 52.15), (-0.33, 52.23), (0.13, 52.12),
             (0.63, 51.99), (1.18, 51.96), (2.8, 51.78)]
ENG_NORTH = [(-8, 53.38), (-3.22, 53.37), (-2.87, 53.26), (-2.38, 53.29),
             (-2.14, 53.39), (-2.15, 53.53), (-1.76, 53.53), (-1.24, 53.54),
             (-0.75, 53.72), (-0.20, 53.78), (0.38, 53.67), (2.8, 53.60)]

MASKS = {
    'FRA': [
        (1, FR_WEST[11:] + [(11, 39)] + FR_EAST[:0:-1]),
        (2, FR_WEST + [(-8, 39), (-8, 54)]),
        (3, FR_WEST[:12] + FR_EAST[1:] + [(11, 54)]),
    ],
    'ENG': [
        (1, ENG_SOUTH + [(2.8, 48), (-8, 48)]),
        (2, ENG_NORTH + ENG_SOUTH[::-1]),
        (3, ENG_NORTH + [(2.8, 57), (-8, 57)]),
    ],
}

# France keeps the existing city and contact IDs, even when the new boundary
# transfers a marker into another territory.
FR_MARKERS = {
    1: ('Südosten', ['Marseille', 'Toulouse', 'Lyon', 'Ajaccio'], ['Montpellier', 'Pau', 'Avignon']),
    2: ('Westen', ['Nantes', 'Bayonne', 'Limoges', 'Saint-Lô'], ['Rennes', 'Poitiers', 'Tours']),
    3: ('Nordosten', ['Paris', 'Lille', 'Épinal', 'Nevers'], ['Amiens', 'Reims', 'Autun']),
}
