OPTION TARGET "c64"
SUB test1()
  a = a + 1
  b = -2 + +3
  c = a * -b
  d = 1e-3 + 2e+4
  x = -(a + b)
END SUB
SUB test2() STATIC
  a = a + 1
END SUB
IF a = 1 THEN
  PRINT "hi", x
ELSE
  FOR i = 1 TO 10
    PRINT i : PRINT i + 1
  NEXT i
END IF
ASM
    lda #$01
    sta $d020
END ASM
