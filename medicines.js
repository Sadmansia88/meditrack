// Built-in medicine names for the suggestion list. One per line: Brand|form|generic|strengths
// Sources (checked December 2026): ACI product list (aci-bd.com), Square product list (squarepharma.com.bd),
// and MedEx / ePharma listings for Beximco, Renata, Incepta, Healthcare and Radiant brands.
// A generic or strength is left empty when it was not confirmed in one of those. Some forms (tablet, capsule)
// were not shown in the source and are the usual form of that brand. This list is not complete.
const CATALOG=`
Napa|tablet|Paracetamol|500mg
Napa|syrup|Paracetamol|120mg/5ml
Napa Pediatric Drops|drops|Paracetamol|80mg/ml
Napa Extra|tablet|Paracetamol + Caffeine|500mg+65mg
Napa Extend|tablet|Paracetamol|665mg
Napa One|tablet|Paracetamol|1000mg
Ace|tablet|Paracetamol|500mg
Ace|syrup|Paracetamol|120mg/5ml
Ace Pediatric Drops|drops|Paracetamol|80mg/ml
Ace Plus|tablet|Paracetamol + Caffeine|500mg+65mg
Ace Duo|tablet|Ibuprofen + Paracetamol|200mg+500mg
Ace Power|tablet|Paracetamol|1000mg
Ace XR|tablet|Paracetamol|665mg
Xcel|tablet|Paracetamol|500mg
Xcel|syrup|Paracetamol|120mg/5ml
Xcel Pediatric Drops|drops|Paracetamol|80mg/ml
Xcel Plus|tablet|Paracetamol + Caffeine|500mg+65mg
Seclo|capsule||
Losectil|capsule||
Sergel|capsule|Esomeprazole|20mg
Sergel|tablet|Esomeprazole|40mg
Maxpro|tablet|Esomeprazole|20mg,40mg
Maxpro|capsule|Esomeprazole|20mg,40mg
Exium MUPS|tablet|Esomeprazole|20mg,40mg
Esonix M MUPS|tablet|Esomeprazole|20mg,40mg
Nexum MUPS|tablet|Esomeprazole|20mg
Esomep|tablet|Esomeprazole|20mg,40mg
Pantonix|tablet||40mg
Pantex|tablet|Pantoprazole|20mg,40mg
Pantex|capsule|Pantoprazole|20mg,40mg
Finix|tablet||
Acifix|tablet|Rabeprazole|20mg
Paricel|tablet|Rabeprazole|20mg
Lanz|capsule|Lansoprazole|30mg
Xeldrin|capsule|Omeprazole|10mg,20mg,40mg
Xeldrin|tablet|Omeprazole|20mg
Famotack|tablet|Famotidine|20mg,40mg
Famotack|syrup|Famotidine|40mg/5ml
Novatac|tablet|Famotidine|20mg,40mg
Avlocid|tablet|Aluminium Hydroxide + Magnesium Hydroxide + Simethicone|
Avlocid Plus|syrup|Aluminium Hydroxide + Magnesium Hydroxide + Simethicone|
Entacyd Plus|tablet||
Simet Pediatric Drops|drops|Simethicone|67mg/ml
Omidon|syrup||
Omidon Pediatric Drops|drops||
Vave|tablet|Domperidone|10mg
Vave|syrup|Domperidone|5mg/5ml
Vave Pediatric Drops|drops|Domperidone|5mg/ml
Deflux|tablet||10mg
Osetron|tablet|Ondansetron|8mg
Osetron|syrup|Ondansetron|4mg/5ml
Colik|tablet|Hyoscine Butyl Bromide|10mg,20mg
Diverin|tablet|Dicycloverine|10mg,20mg
Diverin|syrup|Dicycloverine|10mg/5ml
Algin|tablet||50mg
Algin|syrup||
Tynium|tablet|Tiemonium|50mg
Relacs|syrup|Lactulose|
Zesup|tablet|Zinc Sulfate|20mg
Zesup|syrup|Zinc Sulfate|10mg/5ml
Oral-Z|tablet|Zinc Sulfate|20mg
Oral-Z|syrup|Zinc Sulfate|10mg/5ml
Comet|tablet||500mg
Metform|tablet|Metformin|500mg,850mg
Metform ER|tablet|Metformin|1000mg
Bigmet|tablet||850mg
Glimirid|tablet|Glimepiride|1mg,2mg
Lozide|tablet|Gliclazide|80mg
Diatag|tablet|Pioglitazone|15mg,30mg,45mg
Politor|tablet|Metformin + Pioglitazone|500mg+15mg,850mg+15mg
Diampa|tablet||10mg
Ansulin|injection|Insulin Human|
Mixtard 30|injection|Insulin|
Diasulin R|injection|Insulin Human (Regular)|40 IU/ml,100 IU/ml
Diasulin N|injection|Insulin Human (Isophane)|40 IU/ml,100 IU/ml
Diasulin 30/70|injection|Insulin Human (Premixed)|40 IU/ml,100 IU/ml
Glarine|injection|Insulin Glargine|100 IU/ml
Amdocal|tablet|Amlodipine|2.5mg,5mg,10mg
Amdocal Plus|tablet|Amlodipine + Atenolol|5mg+25mg,5mg+50mg
Camlodin|tablet|Amlodipine|5mg
Camlodin Plus|tablet|Amlodipine + Atenolol|5mg+25mg,5mg+50mg
Cab|tablet|Amlodipine|5mg
Bizoran|tablet||5/20mg
Abecab|tablet|Olmesartan + Amlodipine|
Abetis|tablet|Olmesartan|10mg,20mg,40mg
Abetis Plus|tablet|Olmesartan + Hydrochlorothiazide|20mg+12.5mg
Angilock|tablet|Losartan Potassium|
Angilock Plus|tablet|Losartan Potassium + Hydrochlorothiazide|
Osartil Plus|tablet||
Prosan HZ|tablet|Losartan Potassium + Hydrochlorothiazide|50mg+12.5mg
Rosatan|tablet|Losartan|25mg,50mg
Telma|tablet|Telmisartan|20mg,40mg,80mg
Telma Plus|tablet|Telmisartan + Hydrochlorothiazide|40mg+12.5mg
Tenoren|tablet|Atenolol|25mg,50mg,100mg
Tenocab|tablet|Atenolol + Amlodipine|25mg+5mg,50mg+5mg
Bipinor|tablet|Nebivolol|2.5mg,5mg
Karvedil|tablet|Carvedilol|6.25mg,12.5mg,25mg
Indever|tablet|Propranolol|10mg,40mg
Stril|tablet|Lisinopril|5mg
Dilup|tablet|Furosemide + Spironolactone|20mg+50mg,40mg+50mg
Thalin|tablet|Chlorthalidone|25mg
Anzitor|tablet|Atorvastatin|
Atasin|tablet|Atorvastatin|10mg,20mg,40mg
Rosuva|tablet||5mg
Rolip|tablet||10mg
Recol|tablet|Simvastatin|10mg
Ecosprin|tablet||
Carva|tablet|Aspirin|75mg
Cardoprin|tablet|Aspirin|75mg
Aciprin CV|tablet|Aspirin|75mg
Disprin|tablet|Aspirin|300mg
Anclog|tablet|Clopidogrel|
Anclog Plus|tablet|Clopidogrel + Aspirin|
Clorel|tablet|Clopidogrel|75mg
Clorel-A|tablet|Clopidogrel + Aspirin|75mg+75mg
Tigel|tablet|Ticagrelor|60mg,90mg
Warin|tablet|Warfarin|2mg,5mg
Pactorin|tablet|Nitroglycerin|2.6mg
Moniten|tablet|Isosorbide Mononitrate|20mg
Alatrol|tablet|Cetirizine|
Alatrol Pediatric Drops|drops|Cetirizine|
Atrizin|tablet||10mg
Acitrin|tablet|Cetirizine|10mg
Acitrin|syrup|Cetirizine|5mg/5ml
Acitrin-L|tablet|Levocetirizine|5mg
Alaron|tablet|Loratadine|10mg
Alaron|syrup|Loratadine|5mg/5ml
Deslorin|tablet|Desloratadine|5mg
Deslorin|syrup|Desloratadine|2.5mg/5ml
Fexo|tablet|Fexofenadine|60mg,120mg,180mg
Fexo|syrup|Fexofenadine|
Fenadin|tablet||120mg,180mg
Fenadin|syrup||
Ritch|tablet|Fexofenadine|60mg,120mg,180mg
Antista|tablet|Chlorpheniramine|
Tofen|tablet||1mg
Tofen|syrup||
Alarid|tablet|Ketotifen|1mg
Alarid|syrup|Ketotifen|1mg/5ml
Prosma|tablet|Ketotifen|1mg
Prosma|syrup|Ketotifen|1mg/5ml
Monas|tablet|Montelukast|10mg
Montene|tablet||10mg
Lumona|tablet|Montelukast|10mg
Reversair|tablet|Montelukast|4mg,5mg,10mg
Azmasol|inhaler|Salbutamol|100mcg/puff
Bexitrol F|inhaler|Salmeterol + Fluticasone|
Brodil|inhaler|Salbutamol|100mcg/puff
Brodil|tablet|Salbutamol|2mg,4mg
Brodil|syrup|Salbutamol|2mg/5ml
Brodil Levo|tablet|Levosalbutamol|1mg,2mg
Brodil Levo|syrup|Levosalbutamol|1mg/5ml
Combair HFA|inhaler|Salbutamol + Ipratropium|100mcg+20mcg/puff
Seroxyn|inhaler|Salmeterol + Fluticasone|25mcg+125mcg/puff,25mcg+250mcg/puff
Steradin HFA|inhaler|Beclomethasone|100mcg/puff,250mcg/puff
Teolex CR|capsule|Theophylline|300mg,400mg
Ambrox|syrup|Ambroxol|
Myrox|syrup|Ambroxol|15mg/5ml
Myrox|capsule|Ambroxol|75mg
Adryl|syrup|Diphenhydramine|10mg/5ml
Adovas|syrup|Herbal cough syrup|
Levostar|syrup||
Zimax|tablet|Azithromycin|500mg
Zimax|capsule|Azithromycin|250mg
Zimax|syrup|Azithromycin|200mg/5ml
Zithrin|tablet||500mg
Odazyth|tablet|Azithromycin|500mg
Odazyth|syrup|Azithromycin|200mg/5ml
Cef-3|capsule||
Cefim-3|capsule|Cefixime|200mg,400mg
Cefim-3|syrup|Cefixime|100mg/5ml,200mg/5ml
Cerox-A|tablet|Cefuroxime|250mg,500mg
Cefdox|capsule|Cefpodoxime|100mg
Avlosef|capsule|Cephradine|250mg,500mg
Lebac|capsule||500mg
Ciprocin|tablet||
Floxabid|tablet|Ciprofloxacin|250mg,500mg,750mg
Leflox|tablet|Levofloxacin|500mg,750mg
Evo|tablet||500mg
Avlomox|capsule|Amoxicillin|250mg,500mg
Avlomox|syrup|Amoxicillin|125mg/5ml,250mg/5ml
Fluclox|capsule|Flucloxacillin|250mg,500mg
Phylopen DS|capsule||500mg
Flustar|capsule||500mg
Impedox|capsule|Doxycycline|100mg
Daclin|capsule|Clindamycin|150mg
Amodis|tablet|Metronidazole|
Amotrex|tablet|Metronidazole|200mg,400mg
Amotrex|syrup|Metronidazole|200mg/5ml
Filmet|tablet||400mg
Flamyd|tablet||500mg
Almex|tablet|Albendazole|
Sintel|tablet|Albendazole|400mg
Diar|tablet|Nitazoxanide|500mg
Canazole|tablet|Fluconazole|50mg,150mg,200mg
Rolac|tablet||10mg
Minolac|tablet|Ketorolac|10mg
Flexi|tablet|Aceclofenac|
Celofen|tablet|Aceclofenac|100mg
Zolfin|tablet|Aceclofenac|100mg
Mobifen|tablet|Diclofenac|50mg
Mobifen|capsule|Diclofenac|75mg,100mg
Flamex|tablet|Ibuprofen|200mg,400mg
Flamex|syrup|Ibuprofen|100mg/5ml
Anaflex|tablet|Naproxen|250mg,500mg
Coxia|tablet|Etoricoxib|60mg,90mg,120mg
Tory|tablet||120mg
Liorel|tablet|Baclofen|5mg,10mg
Myolax|tablet||100mg
Calbo|tablet|Calcium Carbonate|500mg
Calbo-D|tablet|Calcium + Vitamin D3|500mg+200 IU
Calboral-DX|tablet|Coral Calcium + Vitamin D3|600mg+400 IU
Aristocal D|tablet||
Acical|tablet|Calcium|500mg
Acical-D|tablet|Calcium + Vitamin D|500mg+200 IU
Ceevit|tablet||
Nutrivit-C|tablet|Vitamin C|250mg
Nutrivit-B|tablet|Vitamin B Complex|
Nutrivit-B|syrup|Vitamin B Complex + Vitamin C + Zinc|
Povital|tablet|Vitamin B1 + B6 + B12|100mg+200mg+200mcg
Phyton|tablet|Mecobalamin|0.5mg
Bextram Gold|tablet|Multivitamin + Multimineral|
Bextram Silver|tablet|Multivitamin + Multimineral|
Bextram Kids|syrup|Multivitamin + Cod Liver Oil|
Revital|tablet|Multivitamin + Multimineral|
Hemofix FZ|tablet||
Polyron|syrup|Iron Polymaltose|50mg/5ml
Mylovit-Z|capsule|Iron + Folic Acid + Vitamin B Complex|
Feridex TR|capsule|Ferrous Sulphate + Folic Acid|
Thyrox|tablet||
Cortan|tablet|Prednisolone|5mg,10mg,20mg
Clonium|tablet|Clonazepam|0.5mg,2mg
Denixil|tablet||0.5mg,1mg
Zolax|tablet|Alprazolam|0.25mg,0.5mg
Frenxit|tablet||
Renxit|tablet||
Adelax|tablet|Flupentixol + Melitracen|0.5mg+10mg
Chear|tablet|Sertraline|25mg,50mg,100mg
Gabarol|capsule|Pregabalin|50mg,75mg,100mg,150mg
Gabapen|tablet|Gabapentin|100mg,300mg
Fluver|tablet|Flunarizine|5mg,10mg
Anleptic|tablet|Carbamazepine|
Citazar|tablet|Levetiracetam|250mg,500mg
Memopil|tablet|Piracetam|800mg,1200mg
Sasolin MR|capsule|Tamsulosin|0.4mg
Anaxyl|capsule|Tranexamic Acid|500mg
Letrol|tablet||2.5mg
Alacot Eye Drops|drops|Olopatadine|0.1%
Alacot DS Eye Drops|drops|Olopatadine|0.2%
Alarid Eye Drops|drops|Ketotifen|
Atier Eye Drops|drops|Hypromellose|0.3%
Tearon Eye Drops|drops|Polyethylene Glycol + Propylene Glycol|0.4%+0.3%
Floxabid Eye Drops|drops|Ciprofloxacin|0.3%
Lotensin Eye Drops|drops|Timolol|0.5%
Maxiflox Eye Drops|drops|Moxifloxacin|0.5%
Icol Eye/Ear Drops|drops|Chloramphenicol|0.5%
Antazol Nasal Drops|drops|Xylometazoline|
Afun|cream|Clotrimazole|1%
Dermasim|cream|Clotrimazole|1%
Neosten|cream||1%
Fungidal|cream||2%
Pevitin|cream||
Betameson|cream||
Clovate|cream|Clobetasol|0.05%
Clovate-N|cream|Clobetasol + Neomycin + Nystatin|
Miconex|cream|Miconazole|2%
Micosone|cream|Miconazole + Hydrocortisone|2%+1%
Permisol|cream|Permethrin|5%
Elimate|cream||5%
Terbex|cream|Terbinafine|1%
Terbex|tablet|Terbinafine|250mg
Skinabin|cream|Terbinafine|1%
Sibalyn|cream|Silver Sulfadiazine|1%
Zocort|cream|Hydrocortisone|1%
Anustat|cream||
`.trim().split('\n').map(l=>{const[name,type,generic,s]=l.split('|');return{name,type,generic,strengths:s?s.split(',').map(x=>x.replace(/(\d)(mg|mcg|ml)/g,'$1 $2')):[]}});
// Bangla spellings people type for the names above
const BN_NAMES={'নাপা':'napa','এইস':'ace','এস':'ace','সেকলো':'seclo','সার্জেল':'sergel','ম্যাক্সপ্রো':'maxpro','লোসেকটিল':'losectil','প্যান্টোনিক্স':'pantonix','ফিনিক্স':'finix','মোনাস':'monas','ফেক্সো':'fexo','অ্যালাট্রল':'alatrol','এলাট্রল':'alatrol','টোফেন':'tofen','জিম্যাক্স':'zimax','সিপ্রোসিন':'ciprocin','ফিলমেট':'filmet','কমেট':'comet','ওমিডন':'omidon','ক্যালবো':'calbo','সিভিট':'ceevit','ইকোস্প্রিন':'ecosprin','অ্যাজমাসল':'azmasol','থাইরক্স':'thyrox','রোলাক':'rolac','বিজোরান':'bizoran','অ্যামডোকাল':'amdocal','প্যারাসিটামল':'paracetamol','মেটফরমিন':'metformin','ইনসুলিন':'insulin'};
