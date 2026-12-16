import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter as L
OUT='/tmp/claude-0/-home-user-test/3f580401-dccc-54df-98cd-620058e14ccb/scratchpad/pldnew/'
M=['Mars 2027','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre','Janvier 2028','Février 2028']
# name, unit label, cu, per_unit_people, q300, q100, part%, taux%, cal300{monthidx:label}, cal100, source
A=[
('HORS LIGNE',[
 ('Abribus Blois, réseau 34 faces','semaine',3096,66900,8,2,60,0.10,{1:'2 sem.',3:'2 sem.',6:'2 sem.',9:'2 sem.'},{1:'2 sem.'},"Adintime, réseau Blois 34 faces : 3 096 € HT la semaine. 66 900 personnes par semaine (ratio du cours : 90 abris = 177 000 contacts, appliqué à 34 faces)."),
 ('Impression affiches abribus','affiche',3.45,0,136,34,None,None,{1:'',3:'',6:'',9:''},{1:''},"Cours (tarifs supports) : 3,45 € l'affiche. 34 affiches par vague."),
 ('Affichage 4×3 Blois, 18 faces','semaine',2500,45000,4,1,60,0.08,{1:'2 sem.',4:'2 sem.'},{1:'1 sem.'},"Devis relevé par l'équipe 2025-2026 : 18 faces à 2 500 € HT, 45 035 personnes en 7 jours."),
 ('Impression et pose 4×3','vague',230,0,2,1,None,None,{1:'',4:''},{1:''},"Devis relevé par l'équipe 2025-2026 : 230 € HT par vague."),
 ('Arrière de bus Azalys, 19 bus','semaine',1960,50500,6,2,65,0.08,{1:'2 sem.',6:'2 sem.',9:'2 sem.'},{1:'2 sem.'},"Devis relevé par l'équipe 2025-2026 : 1 960 € HT la semaine. Contacts : ratio du cours (47 bus = 125 000 contacts) appliqué à 19 bus."),
 ('Presse : La Nouvelle République, édition Loir-et-Cher','page',3500,100000,4,2,40,0.05,{1:'1 page',3:'1 page',7:'1 page',9:'1 page'},{1:'1 page',7:'1 page'},"Cours : page en semaine 3 500 €. Environ 100 000 lecteurs par édition (hypothèse à partir de 513 000 lecteurs sur 5 départements)."),
 ('Presse : La République du Centre (Orléans)','page',3500,167000,2,0,25,0.03,{1:'1 page',4:'1 page'},{},"Cours : 167 000 lecteurs, 3 500 € la page en semaine."),
 ('Radio locale ici Orléans / ici Touraine, spot 30 s','semaine',1000,60000,6,0,45,0.03,{1:'2 sem.',3:'2 sem.',7:'2 sem.'},{},"Cours : spot local 200 à 1 500 € la semaine. Contacts par semaine : hypothèse équipe."),
 ('Création du spot radio','spot',800,0,1,0,None,None,{0:''},{},"Cours : création d'un spot radio 300 à 1 000 €."),
 ("Cinéma Cap'Ciné Blois, 5 salles, spot 10 s, 1 an",'contrat annuel',8900,127500,1,1,70,0.20,{i:'' for i in range(1,12)},{i:'' for i in range(1,12)},"Devis relevé par l'équipe 2025-2026 : 8 900 € par an. Contacts : 5/11 des 280 549 entrées 2022 (CNC)."),
 ('Montage du spot cinéma (à partir du tutoriel)','spot',1500,0,1,1,None,None,{0:''},{0:''},"Hypothèse équipe."),
 ('Écrans DOOH salles de sport et de spectacle','semaine',2000,15000,4,0,70,0.08,{6:'2 sem.',10:'2 sem.'},{},"Cours : DOOH à partir de 2 000 € la semaine. Contacts : hypothèse équipe."),
 ('Flyers A6 papier recyclé (commerces, office de tourisme, université)','flyer',0.06,1,20000,10000,80,1.50,{i:'' for i in range(0,7)},{i:'' for i in range(0,7)},"Cours : rendement d'un document non adressé 1,5 %. Coût impression et création : hypothèse équipe."),
 ('Goodies PAZAPA (tote bags, stickers) sur les événements','goodie',1.5,1,5000,2000,90,5.00,{3:'',6:'',7:'',9:''},{3:'',7:''},"Cours : 0,50 à 2 € le goodie. Remis contre un scan du QR code (hypothèse 5 %)."),
 ('Stand PAZAPA sur événement (Fête de la musique, JEP, RDV de l’histoire, Noël)','événement',1500,5000,4,2,80,5.00,{3:'Fête musique',6:'JEP',7:'RDV histoire',9:'Noël'},{3:'Fête musique',7:'RDV histoire'},"Rendez-vous de l'histoire : 50 000 à 55 000 visiteurs. 5 000 personnes au contact du stand par événement : hypothèse."),
]),
('EN LIGNE',[
 ('Publicité Instagram + Facebook, ciblage 50 km','1 000 impressions',10,1000,4000,900,60,0.06,{1:'',2:'',3:'',4:'',5:'',6:'',9:''},{1:'',2:'',4:'',5:''},"CPM France 10 à 20 € (La Fabrique du Net). Taux de clic 0,9 % et installation 4 % (cours)."),
 ('Publicité TikTok (In-Feed et Spark Ads)','1 000 impressions',6,1000,4500,1200,50,0.08,{1:'',2:'',4:'',5:'',7:''},{1:'',2:'',7:''},"CPM TikTok France 3 à 8 € (Adintime). Taux de clic 1 % et installation 4 % (cours)."),
 ('Google Ads Search (« que faire à Blois »…)','clic',0.5,14.9,40000,12000,90,0.30,{1:'',2:'',3:'',4:'',5:'',6:'',9:''},{1:'',2:'',3:'',4:'',5:''},"Coût par clic 0,50 € retenu. Taux de clic 6,7 % (cours) : 14,9 impressions par clic. 4 % des clics installent."),
 ('Google Display + retargeting','1 000 impressions',3.8,1000,3000,800,70,0.03,{1:'',2:'',3:'',4:'',5:'',6:''},{1:'',2:'',3:''},"Cours : CPM display 3,80 €, taux de clic 0,46 %, installation 4 %."),
 ('Campagne en anglais (Meta + Google), Royaume-Uni et Irlande','1 000 impressions',10,1000,800,0,40,0.04,{2:'',3:'',4:'',5:''},{},"Lignes Tours-Londres et Tours-Dublin. CPM Meta 10 €."),
 ('Nano-influenceurs locaux (1 Reel)','Reel',150,5000,15,8,60,0.20,{1:'5 Reels',3:'5 Reels',6:'5 Reels'},{1:'4 Reels',3:'4 Reels'},"Reel nano-influenceur 50 à 200 € (La Fabrique du Net). Vues : hypothèse."),
 ('Micro-influenceurs Val de Loire (post + story)','collaboration',2000,30000,4,1,60,0.20,{2:'2 collab.',4:'2 collab.'},{2:'1 collab.'},"Kolsquare 2026 : post micro-influenceur, médiane 1 946 €. Vues : hypothèse."),
 ('Jeu-concours dans l’appli (lots + relais)','campagne',2500,10000,2,1,90,5.00,{1:'',2:'',9:'Noël'},{1:''},"Lots : entrées au château, paniers des commerçants. Participation via l'appli. Hypothèse 5 %."),
 ('Parrainage avec code avantage','filleul',2,6.7,1500,750,90,15.00,{i:'' for i in range(2,12)},{i:'' for i in range(2,12)},"Bon de 2 € chez un commerçant par filleul. Hypothèse : 15 % des invitations aboutissent."),
 ('Référencement : landing page, fiches App Store et Google Play (FR/EN)','forfait',6000,30000,1,0.5,90,4.00,{i:'' for i in range(0,12)},{i:'' for i in range(0,12)},"Hypothèse équipe : 30 000 visites par an, installation 4 % (cours)."),
]),
('SYNERGIES LOCALES',[
 ('Emailing via les bases partenaires (office de tourisme, Ville, Fondation du Doute)','e-mail',0.04,1,40000,30000,85,1.00,{1:'',3:'',6:'',9:''},{1:'',6:''},"Cours : rendement mailing 10 % sur clients fidèles ; 1 % retenu car la base n'est pas celle de PAZAPA."),
 ('Journaux municipaux et site de la Ville / Agglopolys','parution',500,25000,2,2,80,0.50,{1:'',6:''},{1:'',6:''},"La Ville est commanditaire : espace offert, seule la maquette est payée. 25 000 exemplaires : à confirmer."),
 ('Kit vitrine commerçants partenaires (vitrophanie + présentoir QR)','commerce',25,6000,60,40,60,0.10,{i:'' for i in range(0,12)},{i:'' for i in range(0,12)},"Hypothèse : 500 passages par mois devant la vitrine sur 12 mois."),
 ('Partenariat Château royal et Maison de la Magie (QR code sur les billets)','saison',6000,468000,1,0.5,70,0.50,{i:'' for i in range(1,9)},{i:'' for i in range(1,9)},"Fréquentation 2023 : château 359 082 entrées, Maison de la Magie 117 993 (ADT 41)."),
]),
('INTERNATIONAL',[
 ('Affichage gare de Blois-Chambord','semaine',1500,33600,8,4,60,0.08,{1:'2 sem.',2:'2 sem.',4:'2 sem.',5:'2 sem.'},{1:'2 sem.',2:'2 sem.'},"1 750 000 voyageurs par an (préfecture, 2024), soit 33 600 par semaine. Tarif : hypothèse, devis à demander."),
 ('Affichage aéroport de Tours (hall arrivées)','mois',800,10800,6,0,30,0.20,{i:'' for i in range(1,7)},{},"Aéroport de Tours : 200 000 passagers par an. Tarif : hypothèse, devis à demander."),
 ('Office de tourisme Blois Chambord (présentoir, guide, plan)','saison',1500,118000,1,1,85,1.00,{i:'' for i in range(1,8)},{i:'' for i in range(1,8)},"87 975 visiteurs par an + plan de Blois 30 000 exemplaires. Coût : hypothèse."),
 ('Flyers FR/EN et présentoirs dans 40 hôtels et campings','hébergement',30,1500,40,20,80,1.00,{i:'' for i in range(1,7)},{i:'' for i in range(1,7)},"Hypothèse : 1 500 clients par hébergement et par saison."),
]),
('PILOTAGE',[
 ('Création et déclinaison des supports (agence)','forfait',15000,0,1,0.5,None,None,{0:''},{0:''},"Hypothèse équipe : déclinaison des créations, shooting photo et vidéo."),
 ('Suivi des résultats (liens tracés, codes, outil d’analyse)','forfait',4000,0,1,0.5,None,None,{i:'' for i in range(0,12)},{i:'' for i in range(0,12)},"Hypothèse équipe."),
]),
]
thin=Side(style='thin',color='BFBFBF'); B=Border(left=thin,right=thin,top=thin,bottom=thin)
HEAD=PatternFill('solid',fgColor='1F3864'); FAM=PatternFill('solid',fgColor='D9E1F2'); SUB=PatternFill('solid',fgColor='F2F2F2'); TOT=PatternFill('solid',fgColor='FFE699'); ORA=PatternFill('solid',fgColor='FF9900')
blue=Font(color='0000FF'); bold=Font(bold=True)
def build(budget,scen):
    wb=openpyxl.Workbook(); ws=wb.active; ws.title=f'Scénario {budget//1000} k€'
    ws['A1']=f'PAZAPA – Plan marketing chiffré, scénario {budget//1000} 000 € HT (12 mois, mars 2027 à février 2028)'; ws['A1'].font=Font(bold=True,size=14)
    ws['A2']="Chiffres en bleu = hypothèses tapées à la main (tarifs, quantités, taux). Chiffres en noir = calculs. Case orange = action active ce mois-là."; ws['A2'].font=Font(italic=True,size=9)
    hdr=['Support de communication','Coût unitaire (€)','Quantité','Budget (€)','Personnes touchées','Part de la cible (%)','Contacts utiles','Taux de téléchargement (%)','Téléchargements est.','Coût par contact utile (€)','Coût par téléchargement (€)']+M+['Source / hypothèse']
    r=4
    for i,h in enumerate(hdr,1):
        c=ws.cell(r,i,h); c.font=Font(bold=True,color='FFFFFF'); c.fill=HEAD; c.alignment=Alignment(wrap_text=True,horizontal='center',vertical='center'); c.border=B
    ws.row_dimensions[4].height=45
    r=5; subs=[]; action_rows=[]
    explain_r=None
    for fam,rows in A:
        c=ws.cell(r,1,fam); c.font=bold
        for col in range(1,len(hdr)+1): ws.cell(r,col).fill=FAM
        r+=1; first=r
        for (nm,unit,cu,ppu,q3,q1,part,taux,cal3,cal1,src) in rows:
            q=q3 if scen==300 else q1
            if q==0: continue
            cal=cal3 if scen==300 else cal1
            qlabel=('' if q==int(q) else '')
            ws.cell(r,1,f'{nm} ({unit})')
            ws.cell(r,2,cu).font=blue; ws.cell(r,3,q).font=blue
            ws.cell(r,4,f'=B{r}*C{r}')
            if ppu:
                pt=round(ppu*q)
                ws.cell(r,5,pt).font=blue
                ws.cell(r,6,part).font=blue
                ws.cell(r,7,f'=E{r}*F{r}/100')
                ws.cell(r,8,taux).font=blue
                ws.cell(r,9,f'=G{r}*H{r}/100')
                ws.cell(r,10,f'=D{r}/G{r}')
                ws.cell(r,11,f'=D{r}/I{r}')
                if explain_r is None: explain_r=(r,nm,cu,q,pt,part,taux,ppu)
            for mi,lab in cal.items():
                c=ws.cell(r,12+mi,lab if lab else None); c.fill=ORA; c.alignment=Alignment(horizontal='center'); c.font=Font(size=8)
            ws.cell(r,24,src).font=Font(size=9,color='595959')
            action_rows.append(r); r+=1
        last=r-1
        if fam=='PILOTAGE':
            ws.cell(r,1,'Réserve pour imprévus (budget autorisé – toutes les autres actions)')
            ws.cell(r,4,f'=D{{BUDGET}}-SUM(D6:D{r-1})+SUMIF(A6:A{r-1};"Sous-total*";D6:D{r-1})')
            ws.cell(r,24,'Calcul : budget autorisé moins la somme de toutes les autres actions. Sert aux dépassements de devis.').font=Font(size=9,color='595959')
            reserve_r=r; r+=1; last=r-1
        ws.cell(r,1,f'Sous-total {fam.lower()}').font=bold
        ws.cell(r,4,f'=SUM(D{first}:D{last})')
        if fam!='PILOTAGE':
            for col,ltr in [(5,'E'),(7,'G'),(9,'I')]: ws.cell(r,col,f'=SUM({ltr}{first}:{ltr}{last})')
            ws.cell(r,10,f'=D{r}/G{r}'); ws.cell(r,11,f'=D{r}/I{r}')
        for col in range(1,12): ws.cell(r,col).fill=SUB; ws.cell(r,col).font=bold
        subs.append(r); r+=2
    # total
    tr=r
    ws.cell(tr,1,'TOTAL')
    for col,ltr in [(4,'D'),(5,'E'),(7,'G'),(9,'I')]:
        ws.cell(tr,col,'='+'+'.join(f'{ltr}{s}' for s in (subs if ltr=='D' else subs[:-1])))
    ws.cell(tr,10,f'=D{tr}/G{tr}'); ws.cell(tr,11,f'=D{tr}/I{tr}')
    for col in range(1,12): ws.cell(tr,col).fill=TOT; ws.cell(tr,col).font=bold
    br=tr+1
    ws.cell(br,1,'Budget autorisé'); ws.cell(br,4,budget).font=Font(bold=True,color='0000FF')
    ws.cell(br+1,1,'Écart au budget autorisé (doit être égal à 0)'); ws.cell(br+1,4,f'=D{br}-D{tr}')
    # fix reserve formula: simpler = budget - (subtotals except pilotage) - other pilotage rows
    other=[x for x in range(subs[-2]+2,reserve_r) if x in action_rows]
    ws.cell(reserve_r,4,f'=D{br}-('+'+'.join(f'D{s}' for s in subs[:-1])+'+'+'+'.join(f'D{x}' for x in other)+')')
    # explanation block
    er=br+4
    ws.cell(er,1,'Comment lire les calculs (exemple : '+explain_r[1]+')').font=Font(bold=True,size=12)
    x=explain_r[0]
    lines=[
     f'Budget (D) = coût unitaire × quantité  →  =B{x}*C{x}',
     f'Contacts utiles (G) = personnes touchées × part de la cible ÷ 100  →  =E{x}*F{x}/100 (on ne garde que les personnes qui sont dans la cible)',
     f'Téléchargements estimés (I) = contacts utiles × taux de téléchargement ÷ 100  →  =G{x}*H{x}/100',
     f'Coût par contact utile (J) = budget ÷ contacts utiles  →  =D{x}/G{x}',
     f'Coût par téléchargement (K) = budget ÷ téléchargements estimés  →  =D{x}/I{x} (même logique que la colonne ROI du PLD 2025)',
     'Sous-totaux = SOMME des lignes de la famille ; TOTAL = addition des sous-totaux ; coûts moyens du total = total budget ÷ total contacts (ou téléchargements).',
     'Les taux de téléchargement reprennent les taux du cours (4 % des clics installent l’appli, 1,5 % de rendement pour un document non adressé) et des hypothèses de l’équipe : ce sont des ordres de grandeur.']
    for i,t in enumerate(lines): ws.cell(er+1+i,1,t)
    # formats
    for row in ws.iter_rows(min_row=5,max_row=tr+2):
        for c in row[:11]:
            c.border=B
        row[1].number_format='#,##0.00 €'; row[2].number_format='#,##0.##'; row[3].number_format='#,##0 €'
        row[4].number_format='#,##0'; row[5].number_format='0" %"'; row[6].number_format='#,##0'
        row[7].number_format='0.00" %"'; row[8].number_format='#,##0'; row[9].number_format='0.000 €'; row[10].number_format='#,##0.00 €'
        for c in row[11:23]: c.border=B
    widths={'A':58,'B':12,'C':10,'D':12,'E':13,'F':10,'G':12,'H':13,'I':13,'J':13,'K':14,'X':80}
    for k,v in widths.items(): ws.column_dimensions[k].width=v
    for i in range(12,24): ws.column_dimensions[L(i)].width=9
    ws.freeze_panes='B5'
    p=OUT+f'PLD_PAZAPA_{budget//1000}k.xlsx'; wb.save(p); return p
print(build(100000,100)); print(build(300000,300))
