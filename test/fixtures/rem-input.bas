option target "c64"
rem keep symbols: a+b*2, x:y, "quoted", <= >= <> =
10 rem   keep   intentional   spaces   and:-+*/
note: rem this:should:not:split and "stay raw"
if a=1 then rem after statement + - * / : "x"
print "ok": rem trailing:comment with a+b and "q"

