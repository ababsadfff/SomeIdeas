/**
 * 离线亮星星表与星座连线。
 * 坐标为 J2000 近似值，星等为目视星等近似，供可视化与教学使用。
 * ra 单位小时，dec 单位度。
 */

export const STARS = [
  { id: "sir", nameZh: "天狼星", name: "Sirius", bayer: "α CMa", ra: 6.7525, dec: -16.7161, mag: -1.46, spect: "A1" },
  { id: "can", nameZh: "老人星", name: "Canopus", bayer: "α Car", ra: 6.3992, dec: -52.6957, mag: -0.74, spect: "F0" },
  { id: "arc", nameZh: "大角星", name: "Arcturus", bayer: "α Boo", ra: 14.261, dec: 19.1824, mag: -0.05, spect: "K1" },
  { id: "veg", nameZh: "织女星", name: "Vega", bayer: "α Lyr", ra: 18.6156, dec: 38.7837, mag: 0.03, spect: "A0" },
  { id: "cap", nameZh: "五车二", name: "Capella", bayer: "α Aur", ra: 5.2782, dec: 45.998, mag: 0.08, spect: "G3" },
  { id: "rig", nameZh: "参宿七", name: "Rigel", bayer: "β Ori", ra: 5.2423, dec: -8.2016, mag: 0.13, spect: "B8" },
  { id: "pro", nameZh: "南河三", name: "Procyon", bayer: "α CMi", ra: 7.655, dec: 5.225, mag: 0.34, spect: "F5" },
  { id: "bet", nameZh: "参宿四", name: "Betelgeuse", bayer: "α Ori", ra: 5.9195, dec: 7.4071, mag: 0.42, spect: "M1" },
  { id: "ach", nameZh: "水委一", name: "Achernar", bayer: "α Eri", ra: 1.6286, dec: -57.2368, mag: 0.46, spect: "B6" },
  { id: "had", nameZh: "马腹一", name: "Hadar", bayer: "β Cen", ra: 14.0637, dec: -60.373, mag: 0.61, spect: "B1" },
  { id: "alt", nameZh: "河鼓二 / 牛郎星", name: "Altair", bayer: "α Aql", ra: 19.8464, dec: 8.8683, mag: 0.76, spect: "A7" },
  { id: "acr", nameZh: "十字架二", name: "Acrux", bayer: "α Cru", ra: 12.4433, dec: -63.0991, mag: 0.76, spect: "B0" },
  { id: "ald", nameZh: "毕宿五", name: "Aldebaran", bayer: "α Tau", ra: 4.5987, dec: 16.5093, mag: 0.85, spect: "K5" },
  { id: "ant", nameZh: "心宿二", name: "Antares", bayer: "α Sco", ra: 16.4901, dec: -26.4319, mag: 0.96, spect: "M1" },
  { id: "spi", nameZh: "角宿一", name: "Spica", bayer: "α Vir", ra: 13.4199, dec: -11.1614, mag: 0.97, spect: "B1" },
  { id: "pol", nameZh: "北河三", name: "Pollux", bayer: "β Gem", ra: 7.7553, dec: 28.0262, mag: 1.14, spect: "K0" },
  { id: "fom", nameZh: "北落师门", name: "Fomalhaut", bayer: "α PsA", ra: 22.9608, dec: -29.6222, mag: 1.16, spect: "A3" },
  { id: "den", nameZh: "天津四", name: "Deneb", bayer: "α Cyg", ra: 20.6905, dec: 45.2803, mag: 1.25, spect: "A2" },
  { id: "mim", nameZh: "十字架三", name: "Mimosa", bayer: "β Cru", ra: 12.7953, dec: -59.6888, mag: 1.25, spect: "B0" },
  { id: "reg", nameZh: "轩辕十四", name: "Regulus", bayer: "α Leo", ra: 10.1395, dec: 11.9672, mag: 1.35, spect: "B7" },
  { id: "adh", nameZh: "弧矢七", name: "Adhara", bayer: "ε CMa", ra: 6.977, dec: -28.9722, mag: 1.5, spect: "B2" },
  { id: "cas", nameZh: "北河二", name: "Castor", bayer: "α Gem", ra: 7.5766, dec: 31.8883, mag: 1.58, spect: "A1" },
  { id: "sha", nameZh: "尾宿八", name: "Shaula", bayer: "λ Sco", ra: 17.5601, dec: -37.1038, mag: 1.62, spect: "B1" },
  { id: "bel", nameZh: "参宿五", name: "Bellatrix", bayer: "γ Ori", ra: 5.4189, dec: 6.3497, mag: 1.64, spect: "B2" },
  { id: "eln", nameZh: "五车五", name: "Elnath", bayer: "β Tau", ra: 5.4382, dec: 28.6075, mag: 1.65, spect: "B7" },
  { id: "mia", nameZh: "南船五", name: "Miaplacidus", bayer: "β Car", ra: 9.22, dec: -69.7172, mag: 1.67, spect: "A1" },
  { id: "aln", nameZh: "参宿二", name: "Alnilam", bayer: "ε Ori", ra: 5.6036, dec: -1.2019, mag: 1.69, spect: "B0" },
  { id: "alnair", nameZh: "鹤一", name: "Alnair", bayer: "α Gru", ra: 22.1372, dec: -46.961, mag: 1.73, spect: "B7" },
  { id: "alk", nameZh: "参宿一", name: "Alnitak", bayer: "ζ Ori", ra: 5.6793, dec: -1.9426, mag: 1.74, spect: "O9" },
  { id: "ali", nameZh: "玉衡", name: "Alioth", bayer: "ε UMa", ra: 12.9004, dec: 55.9598, mag: 1.76, spect: "A0" },
  { id: "dub", nameZh: "天枢", name: "Dubhe", bayer: "α UMa", ra: 11.0621, dec: 61.751, mag: 1.79, spect: "K0" },
  { id: "mir", nameZh: "天船三", name: "Mirfak", bayer: "α Per", ra: 3.4054, dec: 49.8612, mag: 1.79, spect: "F5" },
  { id: "kau", nameZh: "箕宿三", name: "Kaus Australis", bayer: "ε Sgr", ra: 18.4029, dec: -34.3846, mag: 1.79, spect: "B9" },
  { id: "wez", nameZh: "弧矢一", name: "Wezen", bayer: "δ CMa", ra: 7.1399, dec: -26.3932, mag: 1.83, spect: "F8" },
  { id: "alkaid", nameZh: "摇光", name: "Alkaid", bayer: "η UMa", ra: 13.7923, dec: 49.3133, mag: 1.85, spect: "B3" },
  { id: "sar", nameZh: "尾宿五", name: "Sargas", bayer: "θ Sco", ra: 17.6219, dec: -42.9978, mag: 1.86, spect: "F1" },
  { id: "avi", nameZh: "海石一", name: "Avior", bayer: "ε Car", ra: 8.3752, dec: -59.5095, mag: 1.86, spect: "K3" },
  { id: "men", nameZh: "五车三", name: "Menkalinan", bayer: "β Aur", ra: 5.9921, dec: 44.9474, mag: 1.9, spect: "A1" },
  { id: "atr", nameZh: "三角形三", name: "Atria", bayer: "α TrA", ra: 16.8111, dec: -69.0277, mag: 1.91, spect: "K2" },
  { id: "alh", nameZh: "井宿三", name: "Alhena", bayer: "γ Gem", ra: 6.6285, dec: 16.3993, mag: 1.93, spect: "A0" },
  { id: "pea", nameZh: "孔雀十一", name: "Peacock", bayer: "α Pav", ra: 20.4275, dec: -56.7351, mag: 1.94, spect: "B2" },
  { id: "pola", nameZh: "勾陈一 / 北极星", name: "Polaris", bayer: "α UMi", ra: 2.5303, dec: 89.2641, mag: 1.98, spect: "F7" },
  { id: "mirz", nameZh: "军市一", name: "Mirzam", bayer: "β CMa", ra: 6.3783, dec: -17.9559, mag: 1.98, spect: "B1" },
  { id: "alph", nameZh: "星宿一", name: "Alphard", bayer: "α Hya", ra: 9.4598, dec: -8.6586, mag: 1.99, spect: "K3" },
  { id: "ham", nameZh: "娄宿三", name: "Hamal", bayer: "α Ari", ra: 2.1195, dec: 23.4624, mag: 2.01, spect: "K2" },
  { id: "dip", nameZh: "土司空", name: "Diphda", bayer: "β Cet", ra: 0.7265, dec: -17.9866, mag: 2.04, spect: "K0" },
  { id: "nun", nameZh: "斗宿四", name: "Nunki", bayer: "σ Sgr", ra: 18.9211, dec: -26.2967, mag: 2.05, spect: "B2" },
  { id: "mirach", nameZh: "奎宿九", name: "Mirach", bayer: "β And", ra: 1.1622, dec: 35.6206, mag: 2.07, spect: "M0" },
  { id: "alpher", nameZh: "壁宿二", name: "Alpheratz", bayer: "α And", ra: 0.1398, dec: 29.0904, mag: 2.07, spect: "B8" },
  { id: "koc", nameZh: "帝星", name: "Kochab", bayer: "β UMi", ra: 14.8451, dec: 74.1555, mag: 2.07, spect: "K4" },
  { id: "sai", nameZh: "参宿六", name: "Saiph", bayer: "κ Ori", ra: 5.7959, dec: -9.6696, mag: 2.07, spect: "B0" },
  { id: "ras", nameZh: "候星", name: "Rasalhague", bayer: "α Oph", ra: 17.5822, dec: 12.56, mag: 2.08, spect: "A5" },
  { id: "alg", nameZh: "大陵五", name: "Algol", bayer: "β Per", ra: 3.1361, dec: 40.9556, mag: 2.09, spect: "B8" },
  { id: "alma", nameZh: "天大将军一", name: "Almach", bayer: "γ And", ra: 2.0649, dec: 42.3297, mag: 2.1, spect: "K3" },
  { id: "deneb", nameZh: "五帝座一", name: "Denebola", bayer: "β Leo", ra: 11.8177, dec: 14.5721, mag: 2.14, spect: "A3" },
  { id: "navi", nameZh: "策星", name: "Navi", bayer: "γ Cas", ra: 0.9451, dec: 60.7167, mag: 2.15, spect: "B0" },
  { id: "miz", nameZh: "开阳", name: "Mizar", bayer: "ζ UMa", ra: 13.3987, dec: 54.9254, mag: 2.23, spect: "A1" },
  { id: "sad", nameZh: "天津一", name: "Sadr", bayer: "γ Cyg", ra: 20.3705, dec: 40.2567, mag: 2.23, spect: "F8" },
  { id: "sch", nameZh: "王良四", name: "Schedar", bayer: "α Cas", ra: 0.6751, dec: 56.5373, mag: 2.24, spect: "K0" },
  { id: "min", nameZh: "参宿三", name: "Mintaka", bayer: "δ Ori", ra: 5.5334, dec: -0.2991, mag: 2.25, spect: "O9" },
  { id: "caph", nameZh: "王良一", name: "Caph", bayer: "β Cas", ra: 0.1529, dec: 59.1498, mag: 2.28, spect: "F2" },
  { id: "dsc", nameZh: "房宿三", name: "Dschubba", bayer: "δ Sco", ra: 16.0056, dec: -22.6217, mag: 2.29, spect: "B0" },
  { id: "lar", nameZh: "尾宿二", name: "Larawag", bayer: "ε Sco", ra: 16.8361, dec: -34.2932, mag: 2.29, spect: "K2" },
  { id: "mer", nameZh: "天璇", name: "Merak", bayer: "β UMa", ra: 11.0307, dec: 56.3824, mag: 2.34, spect: "A1" },
  { id: "izar", nameZh: "梗河一", name: "Izar", bayer: "ε Boo", ra: 14.7498, dec: 27.0742, mag: 2.35, spect: "K0" },
  { id: "eni", nameZh: "危宿三", name: "Enif", bayer: "ε Peg", ra: 21.7364, dec: 9.875, mag: 2.38, spect: "K2" },
  { id: "gir", nameZh: "尾宿九", name: "Girtab", bayer: "κ Sco", ra: 17.7081, dec: -39.03, mag: 2.39, spect: "B1" },
  { id: "phe", nameZh: "天玑", name: "Phecda", bayer: "γ UMa", ra: 11.8972, dec: 53.6948, mag: 2.41, spect: "A0" },
  { id: "sab", nameZh: "宋", name: "Sabik", bayer: "η Oph", ra: 17.1729, dec: -15.7249, mag: 2.43, spect: "A2" },
  { id: "scheat", nameZh: "室宿二", name: "Scheat", bayer: "β Peg", ra: 23.0629, dec: 28.0828, mag: 2.44, spect: "M2" },
  { id: "aludra", nameZh: "弧矢增二十二", name: "Aludra", bayer: "η CMa", ra: 7.4016, dec: -29.3031, mag: 2.45, spect: "B5" },
  { id: "markab", nameZh: "室宿一", name: "Markab", bayer: "α Peg", ra: 23.0793, dec: 15.2053, mag: 2.49, spect: "B9" },
  { id: "gienah", nameZh: "天津九", name: "Gienah", bayer: "ε Cyg", ra: 20.7702, dec: 33.9703, mag: 2.48, spect: "K0" },
  { id: "ruch", nameZh: "阁道三", name: "Ruchbah", bayer: "δ Cas", ra: 1.4303, dec: 60.2353, mag: 2.66, spect: "A5" },
  { id: "segin", nameZh: "阁道二", name: "Segin", bayer: "ε Cas", ra: 1.9066, dec: 63.67, mag: 3.35, spect: "B3" },
  { id: "meg", nameZh: "天权", name: "Megrez", bayer: "δ UMa", ra: 12.2571, dec: 57.0326, mag: 3.32, spect: "A3" },
  { id: "alb", nameZh: "辇道增七", name: "Albireo", bayer: "β Cyg", ra: 19.512, dec: 27.9597, mag: 3.05, spect: "K3" },
  { id: "dcvg", nameZh: "天津二", name: "Fawaris", bayer: "δ Cyg", ra: 19.7496, dec: 45.1308, mag: 2.86, spect: "B9" },
  { id: "she", nameZh: "渐台二", name: "Sheliak", bayer: "β Lyr", ra: 18.8347, dec: 33.3627, mag: 3.52, spect: "B7" },
  { id: "sul", nameZh: "渐台三", name: "Sulafat", bayer: "γ Lyr", ra: 18.9824, dec: 32.6896, mag: 3.25, spect: "B9" },
  { id: "delyr", nameZh: "织女增", name: "Delta Lyr", bayer: "δ Lyr", ra: 18.9084, dec: 36.8986, mag: 4.3, spect: "M4" },
  { id: "zetlyr", nameZh: "织女边", name: "Zeta Lyr", bayer: "ζ Lyr", ra: 18.7462, dec: 37.6051, mag: 4.34, spect: "A4" },
  { id: "ain", nameZh: "毕宿一", name: "Ain", bayer: "ε Tau", ra: 4.4769, dec: 19.1804, mag: 3.53, spect: "K0" },
  { id: "alc", nameZh: "昴宿六", name: "Alcyone", bayer: "η Tau", ra: 3.7914, dec: 24.1051, mag: 2.85, spect: "B7" },
  { id: "tianguan", nameZh: "天关", name: "Tianguan", bayer: "ζ Tau", ra: 5.6274, dec: 21.1426, mag: 2.97, spect: "B4" },
  { id: "meissa", nameZh: "觜宿一", name: "Meissa", bayer: "λ Ori", ra: 5.5856, dec: 9.9342, mag: 3.39, spect: "O8" },
  { id: "wasat", nameZh: "天樽二", name: "Wasat", bayer: "δ Gem", ra: 7.3354, dec: 21.9823, mag: 3.5, spect: "F0" },
  { id: "mebs", nameZh: "井宿五", name: "Mebsuta", bayer: "ε Gem", ra: 6.7322, dec: 25.1311, mag: 3.06, spect: "G8" },
  { id: "tejat", nameZh: "井宿一", name: "Tejat", bayer: "μ Gem", ra: 6.3827, dec: 22.5136, mag: 2.87, spect: "M3" },
  { id: "mek", nameZh: "井宿七", name: "Mekbuda", bayer: "ζ Gem", ra: 7.0685, dec: 20.5703, mag: 3.79, spect: "G0" },
  { id: "propus", nameZh: "钺", name: "Propus", bayer: "η Gem", ra: 6.2479, dec: 22.5068, mag: 3.31, spect: "M3" },
  { id: "algieba", nameZh: "轩辕十二", name: "Algieba", bayer: "γ Leo", ra: 10.3329, dec: 19.8415, mag: 2.08, spect: "K1" },
  { id: "zosma", nameZh: "西上相", name: "Zosma", bayer: "δ Leo", ra: 11.2351, dec: 20.5237, mag: 2.56, spect: "A4" },
  { id: "chertan", nameZh: "西次相", name: "Chertan", bayer: "θ Leo", ra: 11.2373, dec: 15.4296, mag: 3.33, spect: "A2" },
  { id: "adhafera", nameZh: "轩辕十一", name: "Adhafera", bayer: "ζ Leo", ra: 10.2782, dec: 23.4173, mag: 3.43, spect: "F0" },
  { id: "rasalas", nameZh: "轩辕九", name: "Rasalas", bayer: "μ Leo", ra: 9.8794, dec: 26.007, mag: 3.88, spect: "K2" },
  { id: "kausm", nameZh: "斗宿二", name: "Kaus Media", bayer: "δ Sgr", ra: 18.3499, dec: -29.8281, mag: 2.72, spect: "K3" },
  { id: "kausb", nameZh: "斗宿一", name: "Kaus Borealis", bayer: "λ Sgr", ra: 18.4662, dec: -25.4217, mag: 2.82, spect: "K1" },
  { id: "ascella", nameZh: "斗宿六", name: "Ascella", bayer: "ζ Sgr", ra: 19.0435, dec: -29.8801, mag: 2.6, spect: "A2" },
  { id: "alnasl", nameZh: "箕宿一", name: "Alnasl", bayer: "γ Sgr", ra: 18.0968, dec: -30.4241, mag: 2.98, spect: "K0" },
  { id: "phisgr", nameZh: "斗宿五", name: "Phi Sgr", bayer: "φ Sgr", ra: 18.7609, dec: -26.9908, mag: 3.17, spect: "B8" },
  { id: "tausgr", nameZh: "建星", name: "Tau Sgr", bayer: "τ Sgr", ra: 19.1157, dec: -27.6704, mag: 3.32, spect: "K1" },
  { id: "acrab", nameZh: "房宿四", name: "Acrab", bayer: "β Sco", ra: 16.0906, dec: -19.8055, mag: 2.56, spect: "B1" },
  { id: "fang", nameZh: "房宿一", name: "Fang", bayer: "π Sco", ra: 15.9809, dec: -26.1141, mag: 2.89, spect: "B1" },
  { id: "tausco", nameZh: "心宿三旁", name: "Paikauhale", bayer: "τ Sco", ra: 16.598, dec: -28.216, mag: 2.82, spect: "B0" },
  { id: "lesath", nameZh: "尾宿七", name: "Lesath", bayer: "υ Sco", ra: 17.5127, dec: -37.2958, mag: 2.7, spect: "B2" },
  { id: "pherkad", nameZh: "太子", name: "Pherkad", bayer: "γ UMi", ra: 15.3455, dec: 71.834, mag: 3.0, spect: "A3" },
  { id: "yildun", nameZh: "勾陈二", name: "Yildun", bayer: "δ UMi", ra: 17.5369, dec: 86.5865, mag: 4.35, spect: "A1" },
  { id: "algenib", nameZh: "壁宿一", name: "Algenib", bayer: "γ Peg", ra: 0.2206, dec: 15.1836, mag: 2.83, spect: "B2" },
  { id: "tarazed", nameZh: "河鼓三", name: "Tarazed", bayer: "γ Aql", ra: 19.771, dec: 10.6133, mag: 2.72, spect: "K3" },
  { id: "alshain", nameZh: "河鼓一", name: "Alshain", bayer: "β Aql", ra: 19.9219, dec: 6.4068, mag: 3.71, spect: "G8" },
  { id: "gomeisa", nameZh: "南河二", name: "Gomeisa", bayer: "β CMi", ra: 7.4525, dec: 8.2893, mag: 2.89, spect: "B8" },
  { id: "hassaleh", nameZh: "柱一", name: "Hassaleh", bayer: "ι Aur", ra: 4.9499, dec: 33.1661, mag: 2.69, spect: "K3" },
  { id: "mahasim", nameZh: "柱二", name: "Mahasim", bayer: "θ Aur", ra: 5.9953, dec: 37.2126, mag: 2.65, spect: "A0" },
  { id: "atik", nameZh: "天船一", name: "Atik", bayer: "ζ Per", ra: 3.9022, dec: 31.8836, mag: 2.84, spect: "B1" },
  { id: "alphecca", nameZh: "贯索四", name: "Alphecca", bayer: "α CrB", ra: 15.5781, dec: 26.7147, mag: 2.22, spect: "A0" },
  { id: "muphrid", nameZh: "右摄提一", name: "Muphrid", bayer: "η Boo", ra: 13.9114, dec: 18.3977, mag: 2.68, spect: "G0" },
  { id: "nekkar", nameZh: "七公七", name: "Nekkar", bayer: "β Boo", ra: 15.0324, dec: 40.3906, mag: 3.49, spect: "G8" },
  { id: "seginus", nameZh: "招摇", name: "Seginus", bayer: "γ Boo", ra: 14.5346, dec: 38.3083, mag: 3.04, spect: "A7" },
  { id: "porrima", nameZh: "东上相", name: "Porrima", bayer: "γ Vir", ra: 12.6943, dec: -1.4494, mag: 2.74, spect: "F0" },
  { id: "vindem", nameZh: "东次将", name: "Vindemiatrix", bayer: "ε Vir", ra: 13.0363, dec: 10.9591, mag: 2.85, spect: "G8" },
  { id: "gacrux", nameZh: "十字架一", name: "Gacrux", bayer: "γ Cru", ra: 12.5194, dec: -57.1132, mag: 1.59, spect: "M3" },
  { id: "imai", nameZh: "十字架四", name: "Imai", bayer: "δ Cru", ra: 12.2524, dec: -58.7489, mag: 2.79, spect: "B2" },
  { id: "rigil", nameZh: "南门二", name: "Rigil Kentaurus", bayer: "α Cen", ra: 14.6601, dec: -60.835, mag: -0.27, spect: "G2" },
  { id: "menkent", nameZh: "库楼三", name: "Menkent", bayer: "θ Cen", ra: 14.1114, dec: -36.3699, mag: 2.06, spect: "K0" },
  { id: "eltanin", nameZh: "天棓四", name: "Eltanin", bayer: "γ Dra", ra: 17.9434, dec: 51.4889, mag: 2.24, spect: "K5" },
  { id: "rastaban", nameZh: "天棓三", name: "Rastaban", bayer: "β Dra", ra: 17.5072, dec: 52.3014, mag: 2.79, spect: "G2" },
  { id: "korne", nameZh: "帝座", name: "Kornephoros", bayer: "β Her", ra: 16.5037, dec: 21.4896, mag: 2.78, spect: "G8" },
  { id: "zetaoph", nameZh: "韩", name: "Zeta Oph", bayer: "ζ Oph", ra: 16.6193, dec: -10.5671, mag: 2.54, spect: "O9" },
  { id: "yeed", nameZh: "楚", name: "Yed Prior", bayer: "δ Oph", ra: 16.2391, dec: -3.6943, mag: 2.73, spect: "M0" },
  { id: "gienahc", nameZh: "轸宿一", name: "Gienah Corvi", bayer: "γ Crv", ra: 12.2634, dec: -17.5419, mag: 2.58, spect: "B8" },
  { id: "kraz", nameZh: "轸宿三", name: "Kraz", bayer: "β Crv", ra: 12.5731, dec: -23.3968, mag: 2.65, spect: "G5" },
  { id: "alchiba", nameZh: "右辖", name: "Alchiba", bayer: "α Crv", ra: 12.1402, dec: -24.7289, mag: 4.02, spect: "F0" },
  { id: "minkar", nameZh: "轸宿二", name: "Minkar", bayer: "ε Crv", ra: 12.1687, dec: -22.6198, mag: 3.02, spect: "K2" },
  { id: "algorab", nameZh: "轸宿四", name: "Algorab", bayer: "δ Crv", ra: 12.4977, dec: -16.5154, mag: 2.94, spect: "B9" },
];

export const STAR_BY_ID = Object.fromEntries(STARS.map((s) => [s.id, s]));

export const CONSTELLATIONS = [
  {
    id: "ori",
    nameZh: "猎户座",
    name: "Orion",
    lines: [
      ["bet", "bel"],
      ["bet", "aln"],
      ["bel", "min"],
      ["min", "aln"],
      ["aln", "alk"],
      ["min", "sai"],
      ["alk", "sai"],
      ["sai", "rig"],
      ["rig", "min"],
      ["bet", "meissa"],
      ["bel", "meissa"],
    ],
  },
  {
    id: "uma",
    nameZh: "大熊座",
    name: "Ursa Major",
    lines: [
      ["dub", "mer"],
      ["mer", "phe"],
      ["phe", "meg"],
      ["meg", "dub"],
      ["meg", "ali"],
      ["ali", "miz"],
      ["miz", "alkaid"],
    ],
  },
  {
    id: "umi",
    nameZh: "小熊座",
    name: "Ursa Minor",
    lines: [
      ["pola", "yildun"],
      ["yildun", "koc"],
      ["koc", "pherkad"],
    ],
  },
  {
    id: "cas",
    nameZh: "仙后座",
    name: "Cassiopeia",
    lines: [
      ["caph", "sch"],
      ["sch", "navi"],
      ["navi", "ruch"],
      ["ruch", "segin"],
    ],
  },
  {
    id: "sco",
    nameZh: "天蝎座",
    name: "Scorpius",
    lines: [
      ["acrab", "dsc"],
      ["dsc", "fang"],
      ["dsc", "ant"],
      ["ant", "tausco"],
      ["tausco", "lar"],
      ["lar", "sar"],
      ["sar", "gir"],
      ["gir", "sha"],
      ["sha", "lesath"],
    ],
  },
  {
    id: "cyg",
    nameZh: "天鹅座",
    name: "Cygnus",
    lines: [
      ["den", "sad"],
      ["sad", "alb"],
      ["dcvg", "sad"],
      ["sad", "gienah"],
    ],
  },
  {
    id: "lyr",
    nameZh: "天琴座",
    name: "Lyra",
    lines: [
      ["veg", "zetlyr"],
      ["veg", "delyr"],
      ["zetlyr", "she"],
      ["delyr", "sul"],
      ["she", "sul"],
    ],
  },
  {
    id: "tau",
    nameZh: "金牛座",
    name: "Taurus",
    lines: [
      ["alc", "ain"],
      ["ain", "ald"],
      ["ald", "eln"],
      ["ald", "tianguan"],
    ],
  },
  {
    id: "gem",
    nameZh: "双子座",
    name: "Gemini",
    lines: [
      ["cas", "pol"],
      ["cas", "mebs"],
      ["mebs", "tejat"],
      ["tejat", "propus"],
      ["pol", "wasat"],
      ["wasat", "mek"],
      ["mek", "alh"],
      ["wasat", "alh"],
    ],
  },
  {
    id: "leo",
    nameZh: "狮子座",
    name: "Leo",
    lines: [
      ["reg", "algieba"],
      ["algieba", "adhafera"],
      ["adhafera", "rasalas"],
      ["algieba", "zosma"],
      ["zosma", "deneb"],
      ["deneb", "chertan"],
      ["chertan", "reg"],
      ["zosma", "chertan"],
    ],
  },
  {
    id: "sgr",
    nameZh: "人马座",
    name: "Sagittarius",
    lines: [
      ["alnasl", "kausm"],
      ["kausm", "kau"],
      ["kau", "ascella"],
      ["ascella", "tausgr"],
      ["tausgr", "nun"],
      ["nun", "phisgr"],
      ["phisgr", "kausb"],
      ["kausb", "kausm"],
      ["kausm", "kausb"],
    ],
  },
  {
    id: "and",
    nameZh: "仙女座",
    name: "Andromeda",
    lines: [
      ["alpher", "mirach"],
      ["mirach", "alma"],
    ],
  },
  {
    id: "peg",
    nameZh: "飞马座",
    name: "Pegasus",
    lines: [
      ["markab", "scheat"],
      ["scheat", "alpher"],
      ["alpher", "algenib"],
      ["algenib", "markab"],
      ["markab", "eni"],
    ],
  },
  {
    id: "aql",
    nameZh: "天鹰座",
    name: "Aquila",
    lines: [
      ["tarazed", "alt"],
      ["alt", "alshain"],
    ],
  },
  {
    id: "cma",
    nameZh: "大犬座",
    name: "Canis Major",
    lines: [
      ["sir", "mirz"],
      ["sir", "wez"],
      ["wez", "adh"],
      ["wez", "aludra"],
    ],
  },
  {
    id: "cmi",
    nameZh: "小犬座",
    name: "Canis Minor",
    lines: [["pro", "gomeisa"]],
  },
  {
    id: "aur",
    nameZh: "御夫座",
    name: "Auriga",
    lines: [
      ["cap", "men"],
      ["men", "mahasim"],
      ["mahasim", "eln"],
      ["eln", "hassaleh"],
      ["hassaleh", "cap"],
    ],
  },
  {
    id: "per",
    nameZh: "英仙座",
    name: "Perseus",
    lines: [
      ["mir", "alg"],
      ["mir", "atik"],
    ],
  },
  {
    id: "boo",
    nameZh: "牧夫座",
    name: "Bootes",
    lines: [
      ["arc", "izar"],
      ["izar", "seginus"],
      ["seginus", "nekkar"],
      ["arc", "muphrid"],
    ],
  },
  {
    id: "vir",
    nameZh: "室女座",
    name: "Virgo",
    lines: [
      ["spi", "porrima"],
      ["porrima", "vindem"],
    ],
  },
  {
    id: "cru",
    nameZh: "南十字座",
    name: "Crux",
    lines: [
      ["gacrux", "acr"],
      ["mim", "imai"],
    ],
  },
  {
    id: "cen",
    nameZh: "半人马座",
    name: "Centaurus",
    lines: [
      ["rigil", "had"],
      ["had", "menkent"],
    ],
  },
  {
    id: "dra",
    nameZh: "天龙座",
    name: "Draco",
    lines: [["eltanin", "rastaban"]],
  },
  {
    id: "oph",
    nameZh: "蛇夫座",
    name: "Ophiuchus",
    lines: [
      ["ras", "sab"],
      ["sab", "zetaoph"],
      ["zetaoph", "yeed"],
    ],
  },
  {
    id: "crv",
    nameZh: "乌鸦座",
    name: "Corvus",
    lines: [
      ["gienahc", "algorab"],
      ["algorab", "kraz"],
      ["kraz", "minkar"],
      ["minkar", "gienahc"],
      ["minkar", "alchiba"],
    ],
  },
  {
    id: "crb",
    nameZh: "北冕座",
    name: "Corona Borealis",
    lines: [["alphecca", "seginus"]],
  },
];

export function constellationCentroid(constellation) {
  const ids = new Set();
  for (const [a, b] of constellation.lines) {
    ids.add(a);
    ids.add(b);
  }
  let x = 0;
  let y = 0;
  let z = 0;
  let n = 0;
  for (const id of ids) {
    const s = STAR_BY_ID[id];
    if (!s) continue;
    const ra = s.ra * 15 * (Math.PI / 180);
    const dec = s.dec * (Math.PI / 180);
    x += Math.cos(dec) * Math.cos(ra);
    y += Math.cos(dec) * Math.sin(ra);
    z += Math.sin(dec);
    n += 1;
  }
  if (!n) return { raHours: 0, decDeg: 0 };
  x /= n;
  y /= n;
  z /= n;
  const ra = Math.atan2(y, x) * (180 / Math.PI);
  const dec = Math.asin(Math.max(-1, Math.min(1, z / Math.hypot(x, y, z)))) * (180 / Math.PI);
  return { raHours: ((ra + 360) % 360) / 15, decDeg: dec };
}

export function validateCatalog() {
  const missing = [];
  for (const c of CONSTELLATIONS) {
    for (const [a, b] of c.lines) {
      if (!STAR_BY_ID[a]) missing.push(`${c.id}:${a}`);
      if (!STAR_BY_ID[b]) missing.push(`${c.id}:${b}`);
    }
  }
  return missing;
}
