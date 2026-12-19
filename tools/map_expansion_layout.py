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
        1: ('Westen', [
            ('Osaka','Osaka',135.50,34.69,1), ('Hiroshima','Hiroshima',132.46,34.39,2),
            ('Kochi','Kochi',133.53,33.56,3), ('Himeji','Hyōgo',134.69,34.82,5),
        ], [('Okayama','Okayama',133.93,34.66,4), ('Matsuyama','Ehime',132.77,33.84,2),
             ('Wakayama','Wakayama',135.17,34.23,5)]),
        4: ('Kyūshū und Okinawa', [
            ('Fukuoka','Fukuoka',130.40,33.59), ('Kagoshima','Kagoshima',130.56,31.60),
            ('Kurume','Fukuoka',130.51,33.32), ('Nago','Okinawa',127.98,26.59),
        ], [('Kumamoto','Kumamoto',130.71,32.80), ('Nagasaki','Nagasaki',129.87,32.75),
            ('Naha','Okinawa',127.68,26.21)]),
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
    'ENG': [(1, (-180,-90,180,52.15)), (3, (-180,52.15,180,90))],
    'MEX': [(1, (-180,-90,180,19.7)), (2, (-180,19.7,180,25.5)),
            (3, (-109.5,25.5,180,90)), (4, (-180,25.5,-109.5,90))],
    'JPN': [(1, (131.4,-90,180,35.15)), (2, (-180,35.15,180,37.45)),
            (3, (-180,37.45,180,90)), (4, (-180,-90,131.4,35.15))],
    'USA': [(1, (-180,-90,-111.5,90)), (2, (-111.5,38,-91,90)),
            (3, (-91,38,180,90)), (4, (-111.5,-90,-91,38)), (5, (-91,-90,180,38))],
}
