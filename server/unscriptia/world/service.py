"""How often the trains run: figures counted from the timetables that Western and Central Railway publish (Western of September 2026, Central and
Harbour of October 2024). They are counts, not the timetables themselves: no train numbers and no times of single trains.

For each direction (D away from the city, U towards it) and kind (F fast, S slow):
    trains    how many trains a day pass each station, written only where the number changes
    hours     how the calls at the stations spread over the 24 hours of the day, in thousandths
    ends      where the trains end, the name on their front, and how many a day
    starts    where trains begin
Trains to Badlapur, Ambernath, Karjat and Khopoli go on from Kalyan as trains of the branch (Branch in railway.py), those to Goregaon and Bandra at Vadala Road, those to Kasara at Asangaon.
Trans-Harbour (T) and the line to Uran (U): 252 and 50 trains a day in both directions, with their first and last ones (lists of the lines, December 2021 and December 2025). We found no
count for each end: half of the Trans-Harbour trains go to Vashi, the others to Nerul, where those to Panvel leave our map; and those that go from Belapur to Uran begin at Nerul here.
Their hours are ours: like the Harbour line between Thane and Nerul, and even over the day to Uran.
Beyond Kalyan slow and fast trains share two tracks, so they are counted together there, in F.
"""
SERVICE = {
    "WDF": dict(
        trains=dict(churchgate=191, dadar2=215, andheri=234, malad=230, borivali2=221, dahisar=171, naigaon=158, nallasopara=149, virar=145),
        hours=(14, 1, 0, 0, 2, 24, 39, 51, 53, 61, 50, 66, 53, 39, 57, 53, 49, 52, 67, 61, 71, 55, 48, 32),
        ends=dict(virar={"Virar": 145}, borivali2={"Borivali": 50}, bhayandar={"Bhayandar": 13}, vasai={"Vasai Road": 9}, malad={"Malad": 9}, nallasopara={"Nallasopara": 4}, goregaon={"Goregaon": 4}),
        starts=("churchgate", "dadar2", "andheri")),
    "WDS": dict(
        trains=dict(churchgate=292, mahalaxmi=297, bandra2=315, khar=296, andheri=328, jogeshwari=316, malad=266, borivali2=313, dahisar=131, bhayandar=138, naigaon=105, nallasopara=94, virar=89),
        hours=(34, 15, 1, 0, 12, 34, 44, 48, 54, 53, 55, 51, 54, 52, 45, 50, 51, 51, 54, 55, 54, 50, 46, 37),
        ends=dict(borivali2={"Borivali": 182}, virar={"Virar": 89}, goregaon={"Goregaon": 50}, bhayandar={"Bhayandar": 33}, bandra2={"Bandra": 19}, andheri={"Andheri": 12}, vasai={"Vasai Road": 11}, nallasopara={"Nallasopara": 5}),
        starts=("churchgate", "borivali2", "andheri", "bandra2", "bhayandar", "mahalaxmi")),
    "WUF": dict(
        trains=dict(virar=152, nallasopara=154, vasai=163, bhayandar=193, borivali2=235, malad=243, goregaon=247, vileparle=228, mahim=221, prabhadevi=204),
        hours=(13, 1, 0, 1, 19, 33, 47, 61, 71, 68, 70, 54, 52, 55, 54, 50, 53, 51, 47, 42, 41, 53, 42, 26),
        ends=dict(churchgate={"Churchgate": 204}, andheri={"Andheri": 19}, dadar2={"Dadar": 17}, bandra2={"Bandra": 7}),
        starts=("virar", "bhayandar", "malad", "vasai", "borivali2")),
    "WUS": dict(
        trains=dict(virar=78, nallasopara=88, vasai=99, bhayandar=109, borivali2=281, kandivali=252, goregaon=300, andheri=317, vileparle=280, bandra2=289, mahim=282),
        hours=(18, 4, 0, 2, 22, 35, 47, 46, 56, 61, 58, 55, 53, 47, 50, 46, 52, 53, 55, 56, 54, 51, 45, 34),
        ends=dict(churchgate={"Churchgate": 282}, andheri={"Andheri": 37}, borivali2={"Borivali": 29}, bandra2={"Bandra": 7}),
        starts=("borivali2", "virar", "nallasopara", "andheri", "bhayandar", "goregaon", "bandra2", "vasai")),
    "CDF": dict(
        trains=dict(csmt=121, dadarc=134, diva=126, shahad=76, khadavli=37),
        hours=(20, 0, 0, 0, 3, 13, 21, 37, 51, 89, 92, 66, 38, 41, 33, 38, 41, 56, 103, 96, 61, 32, 32, 37),
        ends=dict(kalyan={"Badlapur": 24, "Kalyan": 22, "Karjat": 18, "Ambernath": 17, "Khopoli": 8}, titwala={"Titwala": 39}, asangaon={"Asangaon": 19, "Kasara": 18}, thane={"Thane": 8}),
        starts=("csmt", "dadarc", "kalyan")),
    "CDS": dict(
        trains=dict(csmt=230, parel=263, kurla=269, vidyavihar=258, vikhroli=255, thane=280, kalwa=209, thakurli=177),
        hours=(31, 7, 0, 0, 4, 32, 44, 53, 50, 51, 50, 49, 51, 52, 52, 53, 53, 56, 54, 49, 54, 54, 55, 46),
        ends=dict(kalyan={"Kalyan": 117, "Ambernath": 21, "Badlapur": 15, "Karjat": 8}, thane={"Thane": 71}, dombivli={"Dombivli": 32}, kurla={"Kurla": 26}),
        starts=("csmt", "vidyavihar", "kurla", "thane", "parel")),
    "CUF": dict(
        trains=dict(asangaon=37, titwala=76, kalyan=130, dombivli=132, thane=139, parel=126),
        hours=(2, 0, 0, 0, 0, 6, 21, 58, 113, 107, 60, 41, 35, 33, 42, 53, 62, 90, 80, 63, 39, 41, 35, 19),
        ends=dict(csmt={"CSMT": 126}, dadarc={"Dadar": 13}, kalyan={"Kalyan": 45}),
        starts=("kalyan", "asangaon", "titwala")),
    "CUS": dict(
        trains=dict(kalyan=172, dombivli=204, thane=272, mulund=247, ghatkopar=250, kurla=265, sion=259, curreyroad=225),
        hours=(12, 2, 0, 1, 22, 38, 49, 55, 53, 54, 54, 55, 55, 53, 52, 46, 47, 50, 50, 56, 52, 51, 47, 45),
        ends=dict(csmt={"CSMT": 225}, parel={"Parel": 34}, thane={"Thane": 25}, kurla={"Kurla": 6}),
        starts=("kalyan", "thane", "kurla", "dombivli")),
    "HDS": dict(
        trains=dict(csmt=261, vadala=305, gtbnagar=215, sanpada=176, kharghar=139),
        hours=(30, 9, 0, 0, 4, 28, 45, 49, 56, 57, 62, 56, 44, 51, 40, 50, 54, 57, 54, 57, 56, 54, 50, 36),
        ends=dict(panvel={"Panvel": 139}, vadala={"Goregaon": 46, "Bandra": 43}, vashi={"Vashi": 38}, belapur={"Belapur": 37}),
        starts=("csmt", "vadala")),
    "HUS": dict(
        trains=dict(panvel=135, belapur=177, vashi=214, gtbnagar=215, vadala=305, sewri=261),
        hours=(15, 1, 0, 0, 25, 41, 48, 55, 58, 60, 56, 48, 48, 42, 51, 51, 56, 62, 56, 52, 53, 52, 36, 34),
        ends=dict(csmt={"CSMT": 261}, vadala={"Vadala Road": 35, "Goregaon": 9}),
        starts=("panvel", "vadala", "belapur", "vashi")),
    "TDS": dict(
        trains=dict(thane=126, juinagar=63),
        hours=(16, 0, 0, 0, 2, 32, 46, 54, 60, 60, 60, 54, 46, 48, 44, 50, 56, 60, 60, 58, 56, 52, 46, 32),
        ends=dict(turbhe={"Vashi": 63}, nerul={"Nerul": 38, "Panvel": 25}),
        starts=("thane",)),
    "TUS": dict(
        trains=dict(nerul=63, turbhe=126),
        hours=(12, 0, 0, 0, 6, 38, 50, 58, 62, 60, 56, 50, 46, 44, 48, 50, 56, 62, 58, 54, 52, 50, 42, 28),
        ends=dict(thane={"Thane": 126}),
        starts=("nerul", "turbhe")),
    "UDS": dict(
        trains=dict(nerul=25),
        hours=(20, 0, 0, 0, 0, 46, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 48),
        ends=dict(uran={"Uran": 25}),
        starts=("nerul",)),
    "UUS": dict(
        trains=dict(uran=25),
        hours=(20, 0, 0, 0, 0, 46, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 54, 48),
        ends=dict(nerul={"Nerul": 25}),
        starts=("uran",)),
}
