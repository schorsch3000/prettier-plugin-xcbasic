OPTION TARGET "c64"
REM keep symbols: a+b*2, x:y, "quoted", <= >= <> =
10 REM keep   intentional   spaces   and:-+*/
note: REM this:should:not:split and "stay raw"
IF a = 1 THEN REM after statement + - * / : "x"
PRINT "ok" : REM trailing:comment with a+b and "q"

