// DecompileRange - disassemble the function at each address in addresses.txt
// and write its Ghidra pseudocode to out/decompiled/fn_<entry>.c.
// Uses a local disassembly (no full-program analysis) so it is fast on huge DLLs.
import ghidra.app.script.GhidraScript;
import ghidra.app.cmd.disassemble.DisassembleCommand;
import ghidra.app.decompiler.DecompInterface;
import ghidra.app.decompiler.DecompileResults;
import ghidra.program.model.address.Address;
import ghidra.program.model.address.AddressSet;
import ghidra.program.model.address.AddressSetView;
import ghidra.program.model.listing.Function;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

public class DecompileRange extends GhidraScript {

    @Override
    public void run() throws Exception {
        Path outDir = Path.of("C:/Users/an06s/AppData/Local/Temp/ghidra_range_out/decompiled");
        Files.createDirectories(outDir);

        List<Long> addrs = new ArrayList<>();
        for (String line : Files.readAllLines(Path.of("C:/Users/an06s/AppData/Local/Temp/addresses.txt"))) {
            line = line.trim();
            if (line.isEmpty() || line.startsWith("#")) continue;
            String hex = (line.startsWith("0x") || line.startsWith("0X")) ? line.substring(2) : line;
            addrs.add(Long.parseLong(hex, 16));
        }

        DecompInterface ifc = new DecompInterface();
        ifc.openProgram(currentProgram);

        for (long a : addrs) {
            Address start = toAddr(a);
            Function old = getFunctionAt(start);
            if (old != null) removeFunction(old);
            AddressSet range = new AddressSet(start, start.add(0x800));
            DisassembleCommand cmd = new DisassembleCommand(start, range, true);
            cmd.enableCodeAnalysis(false);
            cmd.applyTo(currentProgram, monitor);
            AddressSet code = cmd.getDisassembledAddressSet();

            Function fn = createFunction(start, null);
            if (fn == null) {
                println("createFunction failed at " + start);
                continue;
            }
            AddressSet body = new AddressSet(code);
            body.add(start);
            fn.setBody(body);
            println("Decompiling " + fn.getEntryPoint() + " " + fn.getName()
                    + " body=" + fn.getBody() + " instrs=" + fn.getBody().getNumAddresses());
            DecompileResults res = ifc.decompileFunction(fn, 120, monitor);
            if (res == null || res.decompileCompleted() == false) {
                println("DECOMPILE FAILED: " + (res == null ? "null" : res.getErrorMessage()));
                continue;
            }
            String c = res.getDecompiledFunction().getC();
            String name = fn.getEntryPoint().toString().replaceAll("[^0-9A-Za-z]", "_");
            Path out = outDir.resolve("fn_" + name + ".c");
            Files.writeString(out, c);
            println("WROTE " + out + " chars=" + c.length() + " lines=" + c.split("\\R").length);
        }
        
    }
}