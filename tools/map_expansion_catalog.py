"""Expansion zones: (direction, cities, contact locations), real coordinates.

Each row contains label, local administrative region, longitude and latitude.
Countries are ordered by progression; IDs preserve the reserved rulebook slots.
"""
CATALOG = [
    ('land-2', 'Frankreich', 'FRA', (2.5, 46.5), 1, (45.6, 48.0), [
        ('Süden', [
            ('Marseille', 'Provence-Alpes-Côte d’Azur', 5.37, 43.30),
            ('Toulouse', 'Okzitanien', 1.44, 43.60),
            ('Bayonne', 'Nouvelle-Aquitaine', -1.47, 43.49),
            ('Ajaccio', 'Korsika', 8.74, 41.92),
        ], [('Montpellier', 'Okzitanien', 3.88, 43.61), ('Pau', 'Nouvelle-Aquitaine', -0.37, 43.30), ('Avignon', 'Provence-Alpes-Côte d’Azur', 4.81, 43.95)]),
        ('Mitte', [
            ('Lyon', 'Auvergne-Rhône-Alpes', 4.84, 45.76),
            ('Nantes', 'Pays de la Loire', -1.55, 47.22),
            ('Limoges', 'Nouvelle-Aquitaine', 1.26, 45.834),
            ('Nevers', 'Bourgogne-Franche-Comté', 3.16, 46.99),
        ], [('Poitiers', 'Nouvelle-Aquitaine', 0.34, 46.58), ('Tours', 'Centre-Val de Loire', 0.69, 47.39), ('Autun', 'Bourgogne-Franche-Comté', 4.30, 46.95)]),
        ('Norden', [
            ('Paris', 'Île-de-France', 2.35, 48.86),
            ('Lille', 'Hauts-de-France', 3.06, 50.63),
            ('Épinal', 'Grand Est', 6.45, 48.17),
            ('Saint-Lô', 'Normandie', -1.09, 49.12),
        ], [('Rennes', 'Bretagne', -1.68, 48.11), ('Amiens', 'Hauts-de-France', 2.30, 49.89), ('Reims', 'Grand Est', 4.03, 49.26)]),
    ]),
    ('land-3', 'England', 'ENG', (-1.6, 53), 1, (52.15, 53.55), [
        ('Süden', [
            ('London', 'Greater London', -0.13, 51.51),
            ('Bristol', 'South West', -2.59, 51.45),
            ('Salisbury', 'Wiltshire', -1.79, 51.07),
            ('Truro', 'Cornwall', -5.05, 50.26),
        ], [('Exeter', 'Devon', -3.53, 50.72), ('Oxford', 'Oxfordshire', -1.26, 51.75), ('Canterbury', 'Kent', 1.08, 51.28)]),
        ('Midlands und Osten', [
            ('Birmingham', 'West Midlands', -1.90, 52.49),
            ('Norwich', 'Norfolk', 1.30, 52.63),
            ('Shrewsbury', 'Shropshire', -2.75, 52.71),
            ('Lincoln', 'Lincolnshire', -0.54, 53.23),
        ], [('Nottingham', 'Nottinghamshire', -1.15, 52.95), ('Peterborough', 'Cambridgeshire', -0.24, 52.57), ('Stoke-on-Trent', 'Staffordshire', -2.18, 53.02)]),
        ('Norden', [
            ('Leeds', 'West Yorkshire', -1.55, 53.80),
            ('Newcastle upon Tyne', 'Tyne and Wear', -1.61, 54.97),
            ('Carlisle', 'Cumbria', -2.94, 54.89),
            ('Scarborough', 'North Yorkshire', -0.40, 54.28),
        ], [('Lancaster', 'Lancashire', -2.80, 54.05), ('York', 'North Yorkshire', -1.08, 53.96), ('Darlington', 'County Durham', -1.55, 54.52)]),
    ]),
    ('land-4', 'Kanada', 'CAN', (-102, 59), 0, (-111, -88), [
        ('Westen', [
            ('Vancouver', 'British Columbia', -123.12, 49.28),
            ('Calgary', 'Alberta', -114.07, 51.04),
            ('Prince George', 'British Columbia', -122.75, 53.92),
            ('Whitehorse', 'Yukon', -135.06, 60.72),
        ], [('Kelowna', 'British Columbia', -119.49, 49.89), ('Grande Prairie', 'Alberta', -118.80, 55.17), ('Terrace', 'British Columbia', -128.60, 54.52)]),
        ('Mitte', [
            ('Winnipeg', 'Manitoba', -97.14, 49.90),
            ('Saskatoon', 'Saskatchewan', -106.67, 52.13),
            ('Moose Jaw', 'Saskatchewan', -105.55, 50.39),
            ('Churchill', 'Manitoba', -94.17, 58.77),
        ], [('Regina', 'Saskatchewan', -104.62, 50.45), ('Thompson', 'Manitoba', -97.86, 55.74), ('Flin Flon', 'Manitoba', -101.87, 54.77)]),
        ('Osten', [
            ('Toronto', 'Ontario', -79.38, 43.66),
            ('Montréal', 'Québec', -73.57, 45.50),
            ('Halifax', 'Nova Scotia', -63.58, 44.65),
            ('Baie-Comeau', 'Québec', -68.15, 49.22),
        ], [('Ottawa', 'Ontario', -75.70, 45.42), ('Fredericton', 'New Brunswick', -66.64, 45.96), ('Gander', 'Neufundland und Labrador', -54.61, 48.95)]),
    ]),
    ('land-5', 'Mexiko', 'MEX', (-102, 24), 1, (19.7, 25.5), [
        ('Süden und Yucatán', [
            ('Oaxaca', 'Oaxaca', -96.73, 17.06),
            ('Mexiko-Stadt', 'Ciudad de México', -99.13, 19.43),
            ('Tuxtla Gutiérrez', 'Chiapas', -93.12, 16.75),
            ('Bacalar', 'Quintana Roo', -88.39, 18.68),
        ], [('Salina Cruz', 'Oaxaca', -95.19, 16.17), ('Villahermosa', 'Tabasco', -92.93, 17.99), ('Tehuacán', 'Puebla', -97.39, 18.46)]),
        ('Mitte', [
            ('Mérida', 'Yucatán', -89.62, 20.97),
            ('Guadalajara', 'Jalisco', -103.35, 20.67),
            ('Zacatecas', 'Zacatecas', -102.58, 22.77),
            ('Ciudad Valles', 'San Luis Potosí', -99.01, 21.99),
        ], [('León', 'Guanajuato', -101.68, 21.12), ('Durango', 'Durango', -104.67, 24.03), ('Tepic', 'Nayarit', -104.89, 21.51)]),
        ('Norden', [
            ('Tijuana', 'Baja California', -117.02, 32.50),
            ('Monterrey', 'Nuevo León', -100.31, 25.68),
            ('Chihuahua', 'Chihuahua', -106.08, 28.63),
            ('Magdalena de Kino', 'Sonora', -110.96, 30.63),
        ], [('Hermosillo', 'Sonora', -110.96, 29.07), ('Monclova', 'Coahuila', -101.42, 26.91), ('Nuevo Laredo', 'Tamaulipas', -99.50, 27.48)]),
    ]),
    ('land-6', 'Japan', 'JPN', (137, 37.5), 1, (35.15, 37.45), [
        ('Westen und Süden', [
            ('Osaka', 'Osaka', 135.50, 34.69),
            ('Hiroshima', 'Hiroshima', 132.46, 34.39),
            ('Kochi', 'Kochi', 133.53, 33.56),
            ('Kurume', 'Fukuoka', 130.51, 33.32),
        ], [('Kumamoto', 'Kumamoto', 130.71, 32.80), ('Matsuyama', 'Ehime', 132.77, 33.84), ('Naha', 'Okinawa', 127.68, 26.21)]),
        ('Mitte und Osten', [
            ('Tokio', 'Tokio', 139.69, 35.69),
            ('Nagoya', 'Aichi', 136.91, 35.19),
            ('Matsumoto', 'Nagano', 137.97, 36.24),
            ('Fukui', 'Fukui', 136.22, 36.06),
        ], [('Utsunomiya', 'Tochigi', 139.88, 36.56), ('Kofu', 'Yamanashi', 138.57, 35.66), ('Toyama', 'Toyama', 137.21, 36.70)]),
        ('Norden', [
            ('Sapporo', 'Hokkaido', 141.35, 43.06),
            ('Sendai', 'Miyagi', 140.87, 38.27),
            ('Hakodate', 'Hokkaido', 140.73, 41.77),
            ('Akita', 'Akita', 140.10, 39.72),
        ], [('Asahikawa', 'Hokkaido', 142.36, 43.77), ('Morioka', 'Iwate', 141.15, 39.70), ('Sakata', 'Yamagata', 139.84, 38.91)]),
    ]),
    ('land-7', 'Australien', 'AUS', (134, -26), 0, (129, 144.6), [
        ('Westen', [
            ('Perth', 'Western Australia', 115.86, -31.95),
            ('Albany', 'Western Australia', 117.88, -35.02),
            ('Broome', 'Western Australia', 122.24, -17.96),
            ('Kalgoorlie', 'Western Australia', 121.47, -30.75),
        ], [('Geraldton', 'Western Australia', 114.61, -28.77), ('Karratha', 'Western Australia', 116.85, -20.74), ('Esperance', 'Western Australia', 121.89, -33.85)]),
        ('Mitte', [
            ('Adelaide', 'South Australia', 138.60, -34.93),
            ('Darwin', 'Northern Territory', 130.84, -12.46),
            ('Alice Springs', 'Northern Territory', 133.88, -23.70),
            ('Longreach', 'Queensland', 144.25, -23.44),
        ], [('Katherine', 'Northern Territory', 132.27, -14.47), ('Mount Isa', 'Queensland', 139.49, -20.73), ('Coober Pedy', 'South Australia', 134.75, -29.01)]),
        ('Osten und Tasmanien', [
            ('Sydney', 'New South Wales', 151.21, -33.87),
            ('Melbourne', 'Victoria', 144.96, -37.81),
            ('Hobart', 'Tasmanien', 147.33, -42.88),
            ('Toowoomba', 'Queensland', 151.95, -27.56),
        ], [('Cairns', 'Queensland', 145.77, -16.93), ('Wagga Wagga', 'New South Wales', 147.37, -35.11), ('Rockhampton', 'Queensland', 150.51, -23.38)]),
    ]),
    ('land-8', 'USA', 'USA', (-98, 39), 0, (-111.5, -91), [
        ('Westen und Pazifik', [
            ('Los Angeles', 'Kalifornien', -118.24, 34.05),
            ('Seattle', 'Washington', -122.33, 47.61),
            ('Bend', 'Oregon', -121.32, 44.06),
            ('Reno', 'Nevada', -119.81, 39.53),
        ], [('Boise', 'Idaho', -116.20, 43.62), ('Flagstaff', 'Arizona', -111.65, 35.20), ('Eureka', 'Kalifornien', -124.16, 40.80)]),
        ('Mitte', [
            ('Denver', 'Colorado', -104.99, 39.74),
            ('Dallas', 'Texas', -96.80, 32.78),
            ('Duluth', 'Minnesota', -92.10, 46.79),
            ('Tulsa', 'Oklahoma', -95.99, 36.15),
        ], [('Lincoln', 'Nebraska', -96.68, 40.81), ('Rapid City', 'South Dakota', -103.23, 44.08), ('Amarillo', 'Texas', -101.83, 35.22)]),
        ('Osten', [
            ('New York City', 'New York', -74.01, 40.71),
            ('Atlanta', 'Georgia', -84.39, 33.75),
            ('Asheville', 'North Carolina', -82.55, 35.60),
            ('Burlington', 'Vermont', -73.21, 44.48),
        ], [('Pittsburgh', 'Pennsylvania', -80.00, 40.44), ('Knoxville', 'Tennessee', -83.92, 35.96), ('Richmond', 'Virginia', -77.44, 37.54)]),
    ]),
]
