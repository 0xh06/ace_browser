//@category CraftAnything
// Decompile the functions containing the addresses given in ADDRESSES (one 0x... per line)
// and write their pseudo-C to OUTDIR/fn_<entry>.c
import ghidra.app.script.GhidraScript;
import ghidra.app.decompiler.*;
import ghidra.program.model.listing.Function;
import java.io.*;

public class DecompileFunctions extends GhidraScript {
    @Override
    public void run() throws Exception {
        String addrFile = "C:/Users/an06s/AppData/Local/Temp/addresses.txt";
        String outDir = "C:/Users/an06s/OneDrive/Documents/Craft Anything/zen/ghidra-xul/out/decompiled";
        new File(outDir).mkdirs();
        DecompInterface ifc = new DecompInterface();
        ifc.openProgram(currentProgram);
        BufferedReader br = new BufferedReader(new FileReader(addrFile));
        String line;
        while ((line = br.readLine()) != null) {
            line = line.trim();
            if (line.isEmpty() || line.startsWith("#")) continue;
            try {
                long v = Long.decode(line.startsWith("0x") ? line : "0x" + line);
                Function f = getFunctionContaining(toAddr(v));
                if (f == null) {
                    println("NO FUNCTION at " + line);
                    continue;
                }
                DecompileResults res = ifc.decompileFunction(f, 120, monitor);
                if (res != null && res.decompileCompleted()) {
                    File out = new File(outDir, "fn_" + f.getEntryPoint() + ".c");
                    try (FileWriter w = new FileWriter(out)) {
                        w.write(res.getDecompiledFunction().getC());
                    }
                    println("OK " + line + " -> " + out.getName() + " entry=" + f.getEntryPoint() + " blocks=" + f.getBody().getNumAddresses());
                } else {
                    println("FAIL " + line + " " + (res == null ? "null" : res.getErrorMessage()));
                }
            } catch (Exception e) {
                println("ERROR " + line + ": " + e);
            }
        }
        ifc.dispose();
    }
}