## 1. Projektnavn: GridfinityHub

Muligt domæne: [GridfinityHub.io](http://GridfinityHub.io)

## 2. Vision:

At gøre det lige så nemt at lave en perfekt Gridfinity-bøtte som at slic'e en 3D-model.

## 3. Kærne værdi:

GridfinityHub gør det muligt at gå fra en STL-fil til en perfekt placeret Gridfinity-bøtte hurtigere, med færre fejl og uden CAD-erfaring.

## 4. Ide:

Et værktøj, der gør det hurtigt og intuitivt at omdanne enhver STL-fil til en Gridfinity-bøtte med et præcist cutout – uden behov for CAD-erfaring.

## 5. Problemet

Den nuværende gridfinity generator som jeg bruger har nogle problemer som jeg godt vil fikse:

- Brugere spilder tid på manuelt at rotere objekter korrekt, fordi der ikke findes en sikker måde at vende tilbage til original orientering. 
- Rotation er upræcis, og det er let at komme til at ændre objektets orientering ved en fejl..
- Det har ingen mål ud over i hvor mange grid det er i. Svært at få samme højde hver gang.
- Brugere skal manuelt finde midten af kassen, det er ikke præcist og tager lang tid.
- Der er ingen tilbage knap. Man skal uploade sin model igen for at starte forfra.



## 6. Eksisterende løsninger

Den nuværende løsning kan lave gridfinity bøtter men har meget manuelt justering.

Problemer:

- Manuel centrering
- Nemt at rotere ved en fejl
- ingen måde at nulstille ændringer



## 7. Hvorfor vælge GridfinityHub?

- GridfinityHub skal være den hurtigste og mest intuitive måde at lave Gridfinity-cutouts på. Brugeren skal bruge tid på at organisere sine værktøjer – ikke på at kæmpe med softwaren.
- Der ville blive arbejdet videre på ideen og skabe flere produkter af lignende karakter. 
- Det giver en bedre nemmere oplevelse.



## 8. Brugere

Gridfinity brugere

3d printer nørder

Folk som godt vil organisere deres skuffer.

## 9. Bruger flow

Brugeren burde kunne:

- Uploade en STL.
- Se STL-filen i 3d. 
- Bevæge STL-filen i 3d
- Programmet analyser modellen.
- Systemet foreslår automatisk den mindste passende Gridfinity-kassestørrelse ud fra objektets mål.
- Programmet centrere objektet automatisk i kassen
- Lad bruger justere alt andet efter behov, især skal det være nemt at justere højden.
- Lav en custom gridfinity bøtte med et cutout i.
- Download den færdige STL-fil



## 10. Brugers første oplevelse

Første gang brugeren åbner GridfinityHub:

- Brugeren ser en stor upload-knap.
- Brugeren uploader en STL-fil.
- Modellen vises automatisk i 3D.
- Systemet analyserer modellen:
- Mål
- Forslag til Gridfinity størrelse
- Orientering
- Brugeren kan justere:
- Placering
- Rotation
- Højde
- Clearance
- Brugeren eksporterer den færdige STL



## 11. GridfinityHub UI

Før brugeren uploader en model

Når siden åbnes, vises et stort popup i midten:

┌─────────────────────────┐

│					        │

│      GridfinityHub			        │

│                       			        │

│   Upload din STL-fil 			        │

│                        			        │

│     [ Upload STL ]   			        │

│                      			        │

│  eller træk fil hertil 			        │

│                        			        │

└─────────────────────────┘

Målet:

Brugeren ved med det samme, hvad de skal gøre.

Ingen tomt arbejdsområde.

Top bar

Venstre

GridfinityHub logo

Projekt navn

Midten

Menu: Filer, Rediger, Værktøjer, Hjælp

Højre

Save

Export STL (stor tydelig knap)

Senere: Sign in

Venstre panel: Indstillinger

Gridfinity(øverst, fordi det er hovedformålet)

Grid størrelse:

X × Y (f.eks. 3 × 2)

Højde:

U-højde

Clearance:

Justerbar tolerance

Model

Upload STL

Efter upload:

Mål

X: mm

Y: mm

Z: mm

Placering

Automatisk centrering

Knap: Center objekt

Rotation:

X: 0°

Y: 0°

Z: 0°

Knap: Reset rotation

Mulighed senere: Drej 90°

Midten: 3D arbejdsområde

Stort område med:3D STL-visning

Gridfinity-bøtte preview (når genereret)

Brugeren kan:Zoome, Dreje kamera, Flytte objekt

Vigtigt:

Kamera og objekt-bevægelse skal være adskilt.

Brugeren må ikke nemt ændre modellen ved en fejl.

Højre panel: Information / Preview

Viser:

Bøtte information

Gridfinity størrelse

Indvendige mål

Objektets placering

Status

Senere:Estimeret filamentforbrug, Printtid

Export

Primær handling:Øverst højre: [ Export STL ]

Eventuelt også senere: Stor knap i preview-panelet

Designprincipper

Skal føles som en slicer, ikke et CAD-program.

Upload skal være det første brugeren ser.

De vigtigste handlinger skal være nemme at finde.

Automatisk hjælp hvor muligt: Auto center, Forslag til størrelse, Reset rotation, Brugeren skal ikke kunne ødelægge noget ved en fejl. Hurtigt, simpelt og intuitivt

## 12. Produktprincipper og vigtigste problemer

Det største problem brugeren oplever

Problem: Brugere bruger meget tid på manuelt at placere og justere objekter i Gridfinity-bøtter. Små fejl opdages først efter print, hvilket spilder tid og filament.

Løsning: GridfinityHub skal automatisk hjælpe med placering, størrelse og justering, så brugeren kan lave en korrekt bøtte første gang.

## 13. Vigtige design regler

- Hurtigt
- Nemt
- Simpelt
- ## 3D Viewer filosofi
  GridfinityHub skal ikke være et CAD-program.
  3D-vieweren skal hjælpe brugeren med at forstå og justere resultatet:
  - Hvor står objektet i bøtten?
  - Passer størrelsen?
  - Er placeringen korrekt?
  Brugeren skal ikke arbejde med koordinater, mesh eller teknisk modellering.

- Programmet skal automatisk hjælpe brugeren med at undgå fejl. Hvis en funktion kan gøres automatisk (centrering, forslag til kassestørrelse, reset af rotation), skal den være automatisk
- Forudsigeligt (knapper gør altid det, brugeren forventer)
- Brugeren skal aldrig være nødt til at "eyeballe" placering, rotation eller dimensioner. Programmet skal være præcist og hjælpe brugeren med at træffe de rigtige valg.



## 14. MVP - Minimum Viable Product

Skal bygges:

- STL upload
- 3D preview
- Objektets mål i mm (X, Y, Z)
- Forslag til Gridfinity-størrelse
- Automatisk centrering
- Rotation controls
- Reset rotation

Ikke inkluderet endnu:

- Generere Gridfinity-bøtte med cutout
- Eksportere færdig Gridfinity STL
- Gemte modeller
- Brugerkonti
- osv.



## 15. Succeskriterier for MVP

- En bruger kan uploade en STL.
- Programmet viser modellen korrekt.
- Brugeren kan nulstille rotation.
- Brugeren kan centrere modellen med ét klik.
- Brugeren kan se objektets mål.
- Brugeren kan se hvilken Gridfinity-størrelse modellen passer til.



## 16. Ikke et mål

- Ikke erstatte CAD-programmer.
- Ikke have avanceret mesh redigering.
- Ikke have manuelt kontrol over alt.



## 17. Tekniske noter

Frontend: React + Three.js / React Three Fiber

Backend: Python (FastAPI)

3D behandling: STL libraries

Hosting: senere besluttes

## 18. Udviklingsplan

Version 1:

- STL analyse og placering

Version 2: 

- Generere Gridfinity-cutouts

Version 3:

- Gemte modeller/projekter

Version 4:

- Bibliotek og automatisk organisering



## 19. Fremtidige ideer

- Gemte modeller
- Ai drawer planner
- Deling af projekter 
- Offentligt Bibliotek af populære værktøjer

Vigtigste funktion i produktet

Automatisk centrering

MVP: Objektet centreres matematisk baseret på dets mål (bounding box).

Fremtid:

Optimering efter brugervenlighed:

Nem at tage op.

Fingerplads.

Bedre visuel placering.

Produktfilosofi

GridfinityHub skal ikke være et CAD-program.

Det skal:

- Automatisere kedelige valg.
- Forhindre fejl.
- Lade brugeren fokusere på resultatet.

