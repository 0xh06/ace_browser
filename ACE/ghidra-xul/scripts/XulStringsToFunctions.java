//@category CraftAnything
// Searches the program memory for a literal string, follows every code reference to it,
// and decompiles the containing functions. Usage: -postScript XulStringsToFunctions.java -arg <pattern> -arg <outfile>
import ghidra.app.script.GhidraScript;
import ghidra.app.decompiler.DecompInterface;
import ghidra.app.decompiler.DecompileResults;
import ghidra.program.model.address.Address;
import ghidra.program.model.listing.Function;
import ghidra.program.model.listing.FunctionManager;
import ghidra.program.model.mem.Memory;
import ghidra.program.model.symbol.Reference;
import ghidra.program.model.symbol.ReferenceIterator;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

public class XulStringsToFunctions extends GhidraScript {

	@Override
	public void run() throws Exception {
		String[] args = getScriptArgs();
		String pattern = args.length > 0 ? args[0] : "zoom";
		String outPath = args.length > 1 ? args[1] : null;

		PrintWriter out;
		if (outPath != null) {
			out = new PrintWriter(new OutputStreamWriter(new FileOutputStream(outPath), StandardCharsets.UTF_8));
		}
		else {
			out = new PrintWriter(System.out);
		}
		final PrintWriter o = out;

		Memory mem = currentProgram.getMemory();
		FunctionManager fm = currentProgram.getFunctionManager();
		DecompInterface decompiler = new DecompInterface();
		decompiler.setOptions(new ghidra.app.decompiler.DecompileOptions());
		decompiler.openProgram(currentProgram);

		Set<String> seenStrings = new LinkedHashSet<>();
		Set<Function> seenFunctions = new LinkedHashSet<>();
		int asciiHits = 0;
		int utf16Hits = 0;

		for (String encoding : new String[] { "ascii", "utf16le" }) {
			byte[] needle = pattern.getBytes(encoding.equals("ascii") ? StandardCharsets.ISO_8859_1 : StandardCharsets.UTF_16LE);
			Address cur = mem.getMinAddress();
			int guard = 0;
			while (guard++ < 200000) {
				Address hit = mem.findBytes(cur, needle, null, true, monitor);
				if (hit == null) break;
				if (!seenStrings.contains(hit.toString())) {
					seenStrings.add(hit.toString());
					if (encoding.equals("ascii")) asciiHits++; else utf16Hits++;
					o.println("STRING\t0x" + hit.toString() + "\t" + encoding + "\t" + escape(readString(hit, encoding)));
					ReferenceIterator refs = currentProgram.getReferenceManager().getReferencesTo(hit);
					while (refs.hasNext()) {
						Reference ref = refs.next();
						Function f = fm.getFunctionContaining(ref.getFromAddress());
						if (f != null && seenFunctions.add(f)) {
							o.println("REF\t0x" + hit.toString() + "\tfrom\t0x" + ref.getFromAddress() + "\tfunc\t0x" + f.getEntryPoint() + "\t" + f.getName());
						}
					}
				}
				cur = hit.add(1);
			}
		}

		o.println("SUMMARY\tpattern=" + pattern + "\tstrings=" + (asciiHits + utf16Hits) + "\tfunctions=" + seenFunctions.size());

		for (Function f : seenFunctions) {
			o.println("===== FUNCTION\t0x" + f.getEntryPoint() + "\t" + f.getName() + "\tsignature=" + f.getPrototypeString(true));
			DecompileResults res = decompiler.decompileFunction(f, 120, monitor);
			if (res != null && res.decompileCompleted()) {
				o.println(res.getDecompiledFunction().getC());
			}
			else {
				o.println("// DECOMPILE FAILED: " + (res == null ? "null" : res.getErrorMessage()));
			}
			o.println("===== END FUNCTION");
		}

		decompiler.dispose();
		o.flush();
		o.close();
		println("XulStringsToFunctions: pattern=" + pattern + " strings=" + (asciiHits + utf16Hits) + " functions=" + seenFunctions.size());
	}

	private String readString(Address addr, String encoding) {
		try {
			byte[] bytes = new byte[512];
			int n = currentProgram.getMemory().getBytes(addr, bytes, 512);
			if (encoding.equals("ascii")) {
				int end = 0;
				while (end < n && bytes[end] != 0) end++;
				return new String(bytes, 0, end, StandardCharsets.ISO_8859_1);
			}
			else {
				int end = 0;
				while (end + 1 < n && (bytes[end] != 0 || bytes[end + 1] != 0)) end += 2;
				return new String(bytes, 0, end, StandardCharsets.UTF_16LE);
			}
		}
		catch (Exception e) {
			return "<unreadable>";
		}
	}

	private String escape(String s) {
		return s.replace("\t", " ").replace("\r", " ").replace("\n", " ");
	}
}