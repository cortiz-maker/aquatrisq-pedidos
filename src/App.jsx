import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabaseClient.js";
import { PUENTE_URL, SUPABASE_URL } from "./config.js";
import Compras from "./Compras.jsx";
import Planes, { PlanFactura, PlanClienteFicha } from "./PlanPrepago.jsx";
import Habitos, { habitosHabilitado } from "./Habitos.jsx";
import Asistente, { asistenteHabilitado } from "./Asistente.jsx";
import InicioOrbital, { BotonNuevoPedido, BarraCompacta } from "./InicioOrbital.jsx";

// ── Valores de enums (tal cual están en Postgres) ────────────
const TIPOS_PAGO = ["Efectivo", "Transferencia / Medio Digital", "Tarjeta", "Plan PrePago", "Por Cobrar", "Pedido Pagado"];
const TIPOS_DOC = ["boleta", "factura", "sin_documento"];
const MARCAS = ["TrisQ"];
const CHOFERES = ["Italo Loiza", "César Ortiz"];
// Origen de un descuento manual en pedido_descuentos (texto libre, pero acotamos).
const ORIGENES_DESC = ["cliente", "volumen", "plan", "combo", "manual"];

// Estados del ciclo de vida de una cotización.
const ESTADOS_COTIZ = ["borrador", "enviada", "aceptada", "rechazada", "vencida", "procesada"];
const ESTADO_COTIZ_LABEL = {
  borrador: "Borrador", enviada: "Enviada", aceptada: "Aceptada",
  rechazada: "Rechazada", vencida: "Vencida", procesada: "Procesada",
};

// Logo Aquatrisq embebido en base64 (JPEG) para no depender de assets externos
// al generar el PDF de cotización con jsPDF.
const LOGO_AQUATRISQ_B64 = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAQDAwMDAgQDAwMEBAQFBgoGBgUFBgwICQcKDgwPDg4MDQ0PERYTDxAVEQ0NExoTFRcYGRkZDxIbHRsYHRYYGRj/2wBDAQQEBAYFBgsGBgsYEA0QGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBj/wAARCAEEAQQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD7+ooooAKKKKACiiigAooooAKKKKACiiigAooooAKKZJNFDGXlkWNR/E5wP1qvHqmmyuEiv7V2PZZlJ/nTSbFdFuiiikMKKM0UAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUV5J8b9a8SzWOleAvA0s6+IdblZ91vN5TRW0Qy7F/4ATtGfTIrbD0XWqKmnbz7LqzKtVVKDm1c9bor5ms/iv8XPhXAlh8TvCdzqtgpCpqQcBuegMygo5/3tre5r0DQ/2jvhdrK4n1a40mTA+W/gKgn2ZNy/rXXVyvEQXNBc0e8dV+Bz08woy0k+V9nodL8QviXonw90+2+2RS32p3r+XY6ZbY824bIHU8KuSBuPrxmkh8PeLdfs1n8VeJbjTPMAY6ZoL+SsX+y1wQZHPqV2D2rwH40abL4++Jlh4i+HfiGx8RTpbRxrYabceZc2zIxYOFHAXJzkkYIrqNM+NPxa8P6OH8a/C66mhgXbJftmx3Y7tvBTP0Iz2Fdv9nSVCEqNud73sn5WT/4c5vrqdWSq35Vta7Xzsaevwfs6aZ4ki0TXVGqalK21hJNd6g6n1ZgzYzV7WP2bPhnrmnC50GC90KaRA0UttI5UZ6Fo5Mn8ODXKj9qjTLi7ing+H83n48tbia7UBFP+0sbHH0rVb41aL4jtHtNX+I+jeFraVdrppttcy3QB4IE8saoh9whI7EVq6OPpcrjzR76834JGSq4OpdS5X20t+LOI+Cvifxp4e+PB+Hp1afWdLW4uLWePzDLHGIw376MtygyoyOhzjrivXfjTqnhLwp4VbV/EEOr6hd3knk2dlBqlxbo0gXOfkcBFAGScE+gyaPh3qnwJ8LWL2/g7xJoEcsoAmuZ71fPmx/eeQgn6Dj2q/wDEzT/hx4/8FnTdd8V6ZaCJvtFtexXkW+FwCMgE/MCCQV7/AFxWVetGpjI1JQlGOz0s356f1Y0o0pQw0oKSb6a3S8jl/hD4Bl1rwpbeMdd8Ra8YtSXzrfSLbWLn7PBESQoZi+924yctgdMV7TcR3MemPHp3kidU2xefuKZHTdjnFeBeCfDvxk+HOlQx+EptG8Z+F58zwW0kxtZFVvm3JvHyZ64ywyTwM16Fa/EfxKkgj1r4S+LLRuha0MF2gP1WQHH4VhjqU6tVzjJSj01X3WdmbYSpGnTUZRafXR/mtDmfiV8V/H3wzhsp9T8K6Fd2127Rx3Nvfy43AZ2spjBHGT1I4r0P4e+IdW8WfDjTPEes6bDp9xfRmZbeF2cCMk7DkgHlcHHvXzl+0p4zm16fQ/D1x4e1LRo4i12ZdRCKzhx5YwEZgAMNnJz04r6p0y2trDQ7OytSv2eCBIoyvTaqgDHtgUYyjCnhKUnBKcm9V2XzfcWFqyniKi5rxVvx+Rborktb+JPhPRLz+zxfvqmqEEppekxm8uW/4BHnb9WwPevNfH3jf43/APCGXuu6D4Ni8OaZbJ5kkt3Mlxf+WOriIZVAByc5IAPpXHRwVSq0tI37u3/D/I6auKhTTe9u2v8AXzPd6K4T4PeMLrxv8INL1rUJ1m1AB7e7dQFzKjEE4HAyNrY967usK1KVKcqct07G1OoqkFOOzCiiisywooooAKKKKACiiigAooooAKKKKACiiigAooooAQkAZJxXg2i634v8VfEbxB4s8GeGUupLhv7MsNZ1djFY2tnEfvRgfPM0km9ztAGAozXqniFv7dvP+EQtZmVZUEmpSRkgxW5JGzI6NJgqO4UOeoFdFBBDbW0dvbxJFFGoRI0UKqKBgAAdAB2rro1VQi243cu/b/g/1oznqU3VkrOyX5/1/WhxmgeBb9L0at438SXHibURzHE8YhsrU+sUA43f7bZb0xzV7Ufhr8P9Wfff+DdEmc5y/wBjRWP4gA11NFZvE1HLmUremn5FqjC3K1f11/MytB8M+H/C+nGx8PaPZ6bbsdzR20QTcfVsck+5qO68K+H7/V21PU9Mg1C542NejzxDgdI1fIT32gZ71s1zXjbx94S+Hnh1ta8XazBp1tysatlpJm/uxoPmdvYD64qIzqSldNtv7y+SNrW0OgjtreKMJFBGijoqqABUNxpum3QK3VjazA9RJErfzFfGvjr9tnWLiaa1+H3hu2sbYEqt/q582Vh2IiUhV/Fm+lefL8Uv2ovGzGfSr/xhcRnp/ZGlmKMfQpH/AFrvhlta3NJqPqxNrY+85/AXgW5n8648HaBLJjG57CIk/wDjtT2HgzwfpV0LrTPCuiWc4ORLb2MUbD8Qua+Bn8ZftXeGf9Mvbn4gwRryWvdPeZPx3RkV0nhP9s74i6NefZ/F+kab4ghVv3hRPsVyv/fOV/AqPrWksDiHH3Z8y9SVGF78p940YHpXmnwx+O3w/wDipEINC1JrXVgu6TSb4CO4XjkqM4kHupPvivS68udOVN8slZmpnazpEOtad9imnlhjLZYxqjbhjoQ6sMfhWXb+A/Dkenw2Vzbz38EQwkV7cPLGo9BGTsA9gtdLRTjVnFWi7EOEW7tHHat8LPAWrxgt4btLGdR8l1pgNlMn0eLafzyKybfwZ4+0OR7PTPGcPiDRZQUew8SwmSVUIwVW4jwxGOPmU16PRWkcVVS5W7rz1/Pb5EPDwbulZ+Wh8w/Cy+1H4O/HC++G3iVRDpusSK9jIrl4hIciMqxAyGH7snA+ZVzX09XBfFT4ZWHxJ8Ki1MgtNXtCZLC+5/dP/dbHJQ4GccjAI5FJ4A1nxrbadbeHviDoVzFqcK+Wmq25Fxb3gA4ZmXmNyBzuAB6g84rrxc44uKxEdJ7SX6r9Tmw0JYeTov4ej/R/od9RRRXmHeFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFAFLTtKs9LScWqNvuJTPNLIxd5HPdmPJwAAB0AAAwBV2iim227sSVtgoooPSkM8/wDjB8VdH+Enw8l1/UFFzeyt5FhYBsNczYyB7KByzdh7kA/DWgeGvij+098VLnUbq8MojIF1qM4ItdOiJyIo1H44Qcnqx6mrfxk8Uaz8cf2nxoOgv59sl5/YukR5+QAPiSY+zMGcn+6q+lfbvhHRfAnwY+HFj4ZXVdO023t03y3F5MkT3Up+/K2Tksx/IYA4Ar2or6nTXKr1JfgZtrd7GH8Of2dfhp8OrWGa30aLWNXQZbVNTRZpd3qin5Yx6bRn1Jr1gAAYHFcxp/j7w/rVsbnw/wDbtZhBx51jaSPET7SEBD+BpLXxjdXl/JaQ+CfE6tH1knt4oYz9GeQZ/DNedUhWm26m/n/wQVWGlmdTiuM8bfCj4f8AxDtHj8VeGLK8mKkLeKnl3Efusq4Yfnj2rTv/ABLeabaNcT+EtelReotEinYf8BSQsfwBrlLX4+fC6a6e1uvEEmm3CNseHULSa3ZD6NuXg/WilQrv3qSbt21/ImdenB2nK3rofJHxi/Zp8UfCuZvF/g29vNV0G1fzhcREreadjkO+zGVH/PRcY7gda9l/Zw/aTbxnLB4D8e3Ea+IAu2x1E4VdQAH3H7CbAJ44cA9CMH6G0vxH4a8SWx/sfWtN1ONl+ZbadJePcA/zr4U/aW+DT/Cvxxa+MvCAltNB1C43w+QSp027B3hFI6KcFk9CCOwr0aVRYpewxCtLoyk1vHY/QKivLvgH8Ul+KvwhtdXu2QazZt9j1ONeP3ygESAdg6kMPQkjtXqNeRUpunJwlujQKKKKgAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAoorl/HPxA8N/D7w+dU8QXmwtkQWsfzTXDD+FF/mTwO5q6dOVSShBXbJnOMIuUnZI6Z3SONpJGCqoJLMcAD1NedeIvil4bufAnjebwzq6X11oOlTXMs1vlokfy5NgD9GOU7ZxXyz8R/jP4s+IdxJayzNpmi5+TTbZzhh281uDIfb7vt3rY+DEB1jwD8UPC0XNxf+HnaFB1Yqsi4H4uv5177yN0KDrVnqraL1W55FPNo1sRGlTWj6/I4z9kHToJPjbqHiG8QSDQ9EuL1S399iqZ+u0v+ddP8KvD9j8QPiNrHi3xtKZtI0uCTWNSMhLebklgh/wBnhiR6LjvXOfsf3cMvxc1zw/M4Rta8Pz28eePmDK2P++Sx/Cu2+B0UFxeeNvhfqkwsrvXtLl0+J5ONs0YkQr9cOTj/AGTXdzShGvKPxJR+7W/6hjYxnXoxn8N39/Q891/43fGb4s+OW0n4eSazptgAfsGieHx5TxwL0aRkwScYychRnAHrxet+PfjHeagngnxP4z8S280VwttJZ6hePAY3YgASnhsDI5YkAc1p/Drx14q/Z2+L+prqPhyOe9SE6ff6dcsYmKhgwZHAPGVBDYIYH6EOiPin9o79plbyPTUguNRuIWuRbAtHY2sYVSzt7IvU43MQAOgrJQjB/CuRK9z1DW13wX+0V8EI18SSX+tWNmhG++0/UWu7deeBKpJABPHzLj3r03wr4m0z9pjwleaRrVpZab8TNKtzNa3luvlpqkS8FWHY5IBH8JIZeMgd1qHxWE/7WMnheOddR8K3wj0K7s5f3kMkhBVnAPHDtsPqAc9BXzUbZvg1+2nHZ6TI6W2k6/HFEN3JtZio2E9/3cu38KlKqrSkrTtzJr8n+qOZTpYqMobpOz/zRXxc2N83+ttrqFyrYJR42BwRkcggiva/h5qWo/Fn4Z+MPhJ4m1O41G4ubA3mkT3b+Y8M0eMKGbnAbyz9N1cr8d9Kh0j9oDxBDAoWOd47sAcDMkas3/j24/jTfgXfSWH7QXht4zjzpnt2HqrxOP54/KvaxSjicH7VLW3MvJ7nzWFlLDYpQv1s/wAip+xz4ruNC+PFx4XuWaODW7N4mhY4AuIcuv47fNWvvvIPSvzh0pF8Lft+RW9r8kVv4yeFQvGEknZSPykxXs/ib4reK/hd+0T4ltNPuPt2jveiaTS7lyY/njRmMZ6xtlieOPUGvnMRgJYyrelvy39T6fEYuOGipT2bsfW9Fcj4B+I/hr4iaF9v0K6InjAFzZTYE1ux7MO49GHB/SuurwqlOVOThNWaOmE41IqUXdMKKKKgsKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiud8b+MdK8CeCrvxHqzExQjbHCpw08h+7GvuT+Qye1VCEpyUYq7ZMpKCcpPRGJ8UvijpHw08M/abgLdapcArZWAbBkI6s391B3P4Dk18QeJ/FGueMPEk+ueIL57q7l4yeFjXsiL/AAqPT88nmn+LfFeseNPFt14h1ufzLm4bhF+5Cg+7Gg7KB+fJPJNYlff5ZlkMHC71m93+iPjsfj5YqVlpFbL9Qruvg/4tj8F/GDSdWupAljKxs7wt0EUnBY+yttb8DXC0fhXo1aUasHTls1Y4adR05qcd0aXxA0XWf2ff2pxqmjREW9vef2rpRJISe2cndFn0ALxH8D3FerfEvQ7bxJZ2nx0+Gcss2k6gVub0WxxNpt0uNzMBypyPmPZuejA0zRrjw/8AHH4Y23wt8aX6af4l04E+Htbl53cYELnvkAAjPzAAj5l58n0nX/i1+zL8Q7jTLm0Nsk5/f6fdgy2WpION6MODxxuXDDow7V83F1aFVJ/HHSz2kv6+57n10o0sfQ0f/AZ6c3xp07xJpdtZ/FD4caB4xkt02R30yrFPj3O0j/vnAPpUOofGuez8MT+HPh14R0jwRp1xxM2mqDO46ffCrg89cE+hFQJ8RP2bPHRN54i0XXvAmqyfNKdOXzrZm7kBFYD/AL4Wl/tP9lbQlN5N4r8VeJ2XlbK3tXhD+xOxP/QhW0ZYJPmdGSfaza/PlOGWHzC3s+e67/0rj/gX4TfWPiLF4o1Bha6B4dJ1C9vpfljVkBZV3HjOfmPoFPqK8706WX40/tpQ39hDIbbVddW7AI5S0hIbc3p+7iH4nFW/iH8b9c+I+mWvw58BeGP+Ee8MvIscOi6cvmXF82eBIUHzDODsGcnli2K9N8HeHIf2bfhrda9rpt5PiTr9uYbOyVhJ/ZkB6sxHGc4JPQkKoyAxrKvUqVqnNb3pK0V2Xd/mztw9GGBovmfm2c38cNYh1z4+eIrq3dXihmW0VlOQfKQI3/jwapPgPp8mo/tBeHVQEiCSS5c+gSJv6kD8a87d3kkaSR2d2JZmY5LE8kn3r2L4bSj4cfBHxn8YL0COf7K2laMH4Ms7kDK+vz7B9Ef0r1MXbDYN0125V6vQ+fwkXicWped3+Z5j4fkXxd+3xb3dqPMiufF8lypHeOOZnz/3zHXSfGa8W++PnimZDkLe+Tn/AHEVD+qmqn7I+lQn4u6v411HLWnhrR5rt5W/56ONoP12CU1zOo38+q6xd6pckma7ne4kz/edix/nXNl0P9ok1tGKX36/oennlT3IQ7u/9feW/D3iLWfCviG31zQb6SzvYDlZE5DDurDoynuDxX258J/ivpXxM8PFgqWetWqj7ZY7s47eYmeShP4g8HsT8H1reGvEer+EvFFpr+h3JgvLZtyn+Fx3Rh3Ujgj+uK6MzyyGMh2mtn+j8jzMBj5YWXeL3X6n6PUVy/w/8caX8QfA9r4h035C/wC7uLcnLW8o+8h/mD3BBrqK+AqU5U5OE1Zo+yhNTipRejCiiioKCiiigAooooAKKKKACiiigAooooAKKKKACviX4+/EZvG3xEfS7CfdoukO0EG0/LNL0kl9+RtHsM/xV9KfG/xq/gn4Q393aTeXqN7/AKDZkHlXcHLj/dUMfqBXwj2xX1XDuCTbxMvRfq/0+8+ezvFNWoR9X+gUUUV9YfOBRRRQADIORxXqmi/Gm5n8NDwr8SfD1l430HgBL8D7REOnyyEckdicN/tV5XRWFfDU665aiv8A10NqOIqUJc1N2PSbrwF+y/4mlNzp/iTxT4Nkc5NrNGbiJPYEq/H/AAKoU+EP7N+nOJ9Q+Lmv6rGvP2exswjN7Z8o4/SvPKOTXF/ZUelSVvVf5XPSWdV7Wsvx/wAz1+1+Jfw9+HNnLbfBjwFHYX0ieW+vax++uSPYEk/gSB/s15bquranrmsT6rrF9Pe3tw26WedtzMf6AdgOB2qtBBNdXS21rDJPO5wsUSF3Y+yjk16n4f8AglqEWkt4n+JeqQeC/DkI3yTXzqtxIP7qofuk/wC1z6Ka0UMNgFzN2b6vVv8AX5I5pTxOOlbf8kcx8Ofh5q/xE8WLpljugsYcSX1+w+S2j7nPQsRnaPx6A1k/tCfFDSvFWq6f4C8EER+DPDY8i18s/LdzAbWm91HIU98s38Qq/wDE/wCOlle+GT8Mfg/p8+j+FCfKnugrC71Vjwc/xBWPY/M3AOB8teN+IPDOt+F/ER8P6vZ/Z9VSOJns8gvE0ihkjYDo+GXK9s465rzalWWIqKc9Etl+r8/yPocDglhY95Pd/ofQ/wAOrU+Df2Gte11lMd54v1QWUTdCYI/lOPb5J/8AvqvM+9ey/G2GPwn4P8A/C62IC6JpKzXKqeszgLk++VkP/Aq8arvyqP7l1P5m38tl+CPCzerz4hrtoFFFFemeYenfA74iv4C+I0UV7OV0XU2W3vAT8sZzhJf+Ak4P+yT6CvuUEEZFfmZgEYI4r7i+AXjVvGHwhtY7ybzNR0tvsNwWOWYKAY3P1THPqDXynEWCWmJj6P8AR/p9x9FkmKetCXqv1PUqKKK+UPogooooAKKKKACiiigAooooAKKKKACiig9KAPkT9qbxK2ofEfT/AA1FIfJ0u182Rf8AprLz+iKv/fRrwaur+JurnXfjF4l1PeWWTUJUQk/wIfLX9EFcpX6XgKKo4eEPL8ep8JjKvta85+YUUEgDJIA9+K6HQfAnjLxOw/sHwxqd8h/5apAVjH/A2wv610znGCvJ2RhGEpO0VdnPUV6/B+z5r9hYjUPHPijw54StMZZr66V3A+gIX/x6qFxffsw+D483/irXvHF4nWHS4jFCSO275Rj/AIGa4J5pQWkG5PyV/wAdvxO6lleJqfZt6/1c8v8A4gv8R6Dua67Qfhd8QvE2xtI8JanJE/SeaPyIv++pMD8quXX7Uek+H4TF8M/hJ4d0Ajhb7UT9omHv8oXn6ua5+T4h/tK/FyYw6Ve+J72BuDFolsbSAD/adAox/vPXNUzKs1eMFFd5P9F/mejSyNf8vJ/d/m/8j0Z/gVF4diW5+JHxG8MeFYsZMT3AlmI9gSoP4ZrMn8V/sveDywiHiXx7eIONqmC2Y/U+WMf99Vz2l/sn/Em+U6t421jQvCsLfNJcateieY/XacZ+r10WmfCH9nvQrhbfV/GfiLx3qfax0C3ZUc+g2Akj38yuF4qpW/5eOX+FWX3r/M7VgsJh/iS+b/T/AIBi3/7V+qaXayWXw2+H/hnwhE/ypP5YuJ8fkqk/UNWDpnw4+PXx41mLV9YXVLi26rquvO1vbQqepjUgcf8AXNPxr1u58Y6D8N7ZZPBv7P1t4dIP7vU9dtHeX2O4rnP/AAOuB8WfFXx741DQ674huDatwbO1/cQn6qv3v+BE1pQwVWfvQio+bd3+F/zIrZrQorlir+VrHtHwR+G3wh8CeNpLKz1JPFviuxtWu7zWdgNrpyrgFYuSFYk9QWbAOSvSvnX4bwzfFr9tCx1K5jEsV9rcurzqeQIYmMqg+2FjX8a9M8M3P/CD/sefEDxqCIrzVyuiWLdD83yHb+Mrn/gFYH7Ldovh7w78QvilKgA0fS/sNmxH/LaT5zj/AL5iH/Aq5alP2c6vK7vSKb7/APDv8Drw1eU6Kq1NN38ir8W/EP8Awk/xp8Q6okm+EXRtoSOnlxfuxj67Sfxri6UlicuxZjySe57mkr6qlTVOEYLZKx8ZUm6knN9dQooorQgK9t/Zh8StpXxbm0KSQi31e1ZApPHmxZdT/wB8+YK8Srf8D6u2g/EzQNYVsC11CF2/3S4Df+Ok1y42iq1CdPuv+G/E6MJV9lWjPsz9FaKBRX5mfeBRRRQAUUUUAFFFFABRRRQAUUUUAFRzyCG2klPRFLfkM1JUN5CbiwngDBTJGyAkZxkEU1vqDPzhs7DVPEfiH7HpVjcX9/dys6QW6F3ckkk49OeSeB3r0+b4W+Cvh7psWqfGnxxb6VK6+ZHoOlsJruUenAJ/75GP9qqfjf4ueHfgtpt18Pvg/wCReeIAPJ1fxXMiuVcfejiHQkH/AICv+02SOJ8EfAXxl8Q7SXx/4+17/hG/D837+bW9ZcvcXYPO5Fc5IPZmIB/hDV9rXzCc1eL5IdP5n6dvzPBwuUwguevq/wAF/n+R0l1+0Z8O/CkpT4YfB/Tw6cLqevv5kp99o3Ef99iuH8RftLfGbxWzRr4tl023OQLfRIltwo9Nwy//AI9Xp9tf/s8/D1xF4T8AzeNL+Pj+1NffMRb1VGUjH0QfWrJ/aM8XWv7vQvDvhXR4B92K2sScf+PD+VYwwdWo+ZUr+cnr+N2byzHC0fdi/uX9I+U9Rvb2+vmu9YvLi5uXOTNeyM7k/wC85zXQ+CJvh5Hrit8RLPxHdaeSMf2LPEhH+8HGWH+6wNfRf/DRvi66+TXPDnhXWIT96K5sSM/+PH+VVbnUv2efiA5i8WfD2bwbfSf8xTw++I1b1ZFAGPqjVrUo4iMfep6f3Xf/ACZVPNMNN25rep6N4E0r4Gal4a+3fAzwx4R1nxFCoY2XiGRxdqMcnEoZs9ORhf8AaFef+NfjH8ZbbVpdE1W5k8LyRcfYrK2FuVXsQ5yxHoVOK4Txn+z14r8IabH47+G2vjxZoMJM0eo6QxS7tAOdzIhzx3KHI7qK6TwN8dPD/wAQ9It/Afx2VJM4j07xZGoSa2Y8DziB0P8Af+6f4x/FXJhvZ05c7j7Rdb6yXyf5WTLxlCpXjelNp/gzkrK31zxt4xsdMkvbi/1HULhLeOW8laU7mOMksTwOSfYV6F8TfjDb/BO8l+F/wgtLSDULNVTV/ENxCss0k5UEooPGQCMk5AJ2gcE0/TvCV/8AB39orw1N4hdJdJa9BttUQfuZ4nBTfnsV3gkduoyMGvNvi3Y6t8L/ANsO+8Qanpa3kf8AbI160S4H7q8haQSYz7HKH0Kj2rsxtSNecIx1ha6XRu/6djiyihyc8pr307en/Dmnov7S/wAZ/CeuRw+OBLrunXChp9K1uwWBpom6lG2KR3wSGX1FdL8V/DHhq303QfiJ4FUp4X8SQGeK3Ix9llAy0eOw6/L2KsBxiuN+P/x1sPjN/YMGm+GZ9Lj00yO0tzIsksjyBRsXb0UbfqTjgYr2XT/B11Z/Bn4PfCfW4mTV77Um1O7tW+/bW5aSR1YdvlkwR6hvSubDVHQnCpy8t73S7JN3+R15lRjVotPfS3q2cH+0Vct4W+Bnw1+GStsna3bWb5OnztkLn/gUkv8A3zWolv8A8IR+wn4Z0bBjvvFl82qTr0JiB3Ln22rB+def/tAX918RP2u9R0TTmMmy7t9AtFXkAghGx/20eT8q9H/aI1C3X4jad4S08gWXh3TIbGNB0DFQx/8AHRGPwqsHB1KtNS63m/69WicwkqGFcY+SX9eh5BRRXofgH4V3nivSbnxPruqQeHfCdkC1zq92QoYDqIwcA+m48A8cnivoq1eFGPPUdkfK0qM6suSCuzzwkDqQB7mtOz8N+I9QjElh4f1a6Q9Ggs5XB/ELXa6n8evhj8Pmk0/4ReALbWLmPg+IfEALGQj+JEI3Y/74HtXMyftN/tBa85fStUZIxyE0vRkkUfiVc/rXmSzKrL+HTsvN2/BJntU8jdv3k/uRl32jaxpgzqWkahZD1ubZ4h+bAVR37V8xD90bgR7c101t+1V8cNFmEOv3FhfxHhrbV9JEW8enyhDXU6d8T/gd8U2+weOfDX/Cv9cmXYmsaYQbRnPAMgAG0Z/vLj/bFOOZzj/Fp6d07/ho/wAxVckklenK/rofbOk3BvNBsrsnJmgjkz9VB/rVyqGiQw23hrT7e3uo7qGK2jRJ4yCsqhAAwwSMHGetX6+Clbmdj6ZXtqFFFFSMKKKKACiiigAooooAKKKKACvm/wDat+NFz4G8LxeCPDV0Yde1eItNcxth7O1yVJU9nc5VT2AY9cV9F3NxDaWct1cSLHDEhkd26KoGST+ANfm3psF9+0T+1pm6eUWur3zTSkHmCwiGQoPb92qqP9p816GX0Yzm6k/hjqTJnWfBb4YeGtC8DD40/FO2E+kxvjRNFYAnUJQTh2U/eXIO0Hg4LHgDNTx58RPEnxC1w32t3RW2jY/ZrCIkQWy+ijufVjyfYcV237R91fw/FO38NeSlroulWEKaZaxDbGkbLgsB65Xb7BAK8w8PaBqnijxPZ6Bo1v597dyeXGmcAdyzHsoAJJ9BX1+X0Y8ixVTdq/ov63Z8rmeLqVaroR2Ttbu/62MzkkAcknAHqfSut0v4XfEXWIFn07wXrMkTDKyPB5SkexfGa7PxR478Bfs9O3hzwhptn4r8fxrtvtWvV3W+nvjOxFHO4f3VII/ibPFedRePf2nPilNJfaHqHi++t84P9iQm2tl9gyBR+bE1FTM5y1pRSj3l1+X+bN6GSXV6stey/wAzS1P4XfEXR4Wm1DwVrMcSjJkSDzVA9yma5MghipBBBwQeoPoa2pvHf7TvwvlS+1vUPGNjbg9dahN1bt7FnDKPwYGu88O/Ff4dfG2WLw78TtGs/C3iqfEdp4k05dkM0h4VZQemTjhiVPZlOKKeZ1I61Ypx7x/y/wAmFbJLK9KWvZ/5nGeDPHXiXwFr66r4dv2hYkedbvlobhf7rr3+owR2Ndh48+GXh342eF7n4h/Cmwi0/wAVW43614ZQgfaD1MsI6bjzjGA/Q4brx3jfwRrngHxZLoWuwgSAb4Z48+XcR5wHQnt2I6g8GqPhzxHrPhPxHb67oN69pewHKuOQw7ow/iU9wf5810YjCwxMVWou0uj6Pyfl+RxYTG1MJPknt1Xb0Nn4R/GbTIdAPwk+MML3fhSVvJtr2YETaRIDgZJ5CKc89U5HK5A9c8Z6gPCulWfgz4weE7bx94TPz6Nr0bBZ/LxwN4P3wuOjAkc5YVyXjbwDoP7QXhy58d+ALeDTfH1rGH1fQgwVb/HHmxk/xHs3f7rYODXE/CH4y2+g6bN8KPizazXvg2dzAGuFbz9GkBxkfxBFbqo5Q8jjIrxeVJvmjs/ej1T7x8/wkj6KcfbRVWhKz6Pv5P8ArQ7XTvF/wI8EXq6z4B+FFxPrcZ3W9zrVyZEt27MoLvyPUAH3FdD8JfEmpa38QPF/xg8YXP2k6DpEk24/KkZIYhEH8ICI4A/2u5Oa8++JXwy1DwDqEN1BcLqnh6/w+natCQySqRkKxHAbHPHDDkdwNi0mOj/sH/EG/j+WTUtRgsNw6lSYQR+TP+ddlejQjhnOjrz2V27uzeq12PJw9WvWxcadf7OtjjP2YtHm8ZftRW/iLVv3iaalxrl3I54EhyFJP+/Ln/gNVfFWtyeJPHOr6/Kcm+vJZx7KWO0fgu0fhXW/s5r/AGN8Avi34ujGLn7LFp8UnddyNnH4yr+Ved4CjA6DiujLY3q1J9rJfm/zQ88qawp/M7n4UeAx4++IMenXkpg0m0jN5qM+7bshU/dz2LHjPYbj2rB+LPxG1n4z/ETT/AfgKylHhm0mWy0XSLQbVuWXgTsOnQEjPCIM9SxrukvW8F/sNeKtetGMWoeJdRTR0lU4ZYfusAf93zvzrO/ZstLTwf8ADDxx8ZZ7aOa/sFGlaUJACElcKWYfUvEPoGHeuPGVnUrSkteV8sV59X9+nojsy2jGhh/aS66v0Ni08CfCf4FWUK+L9Pg8d+PSiyvYs2bGwYjIBBGCfdgzHqAoNXIvj58WtavRYeE9PsrRFHyWOk6X52xfx3fyFeeeFdB1T4ifE6y0ZrySS81O5L3F3J8zAcvJIfU4BP1wK6j4kfHu78Da5P8ADL4IWdtpFhp0ps7jVEt1nur64U7X25BBw2V3EEsQcYGKutRpUGoSj7So9XfZf10VrnPRqYjHSclLkgu250178ZviZp1sLT4meB7HV9Nm+VodY0prcOPQMRtz/wABNc5q/wAHfhv8XtIuNW+DbDw34ngjMk/ha9kxFOB1MLEnb9QdvTIXrXPeHv2l/ih4Z186L8UrR/EWjS4W+0vV7BYbgRt/EnyLk45AYEHpx1r1bT/htYab+074L1Hwbcyt4a1dP7bspUY/u4kTe8e7rtO5AM9nwc4rnfs0n7vs5JNpr4XbWzX9ep0uOIw0o2lzxbS13V/M8s+BHxz174QeMf8AhBvHH2pPDguDbXFtdKfN0iXOCyg8hM/eTpj5l75+/wCKWOaFJopFkjcBldDkMDyCD3FfJn7Y/wAKLafRIviro1qEu7ZkttXVF4liY7Y5j/tKxCk91Yf3a639kH4iT+K/hDN4W1Kcy3/hx1t0ZzlntXBMWfXbhk+irXj4uEK9JYmmrPqestHY+iaKKK8ooKKKKACiiigAooooAKKKKAPOvj1q82h/s1+M9Qt2KyDTJIVYdjJiP/2evmn9h7RIpvHnivX2QFrOxhs4yR93zZGZsfhEtfRP7R1pLe/ss+NIYVLMtiJsD0jkRz+imvBf2GdQhTWfG2lEjzZIrS5Ueqq0qn9WX869WhpgqjXf/Il7nfftWeFGuNF0fxlbx5a0c2N0R/zzc7oyfYMCP+B1518Nr3/hAvgB8QPivbqh1W2hGl6a7DPlSPtG4f8AApIz9Er678VeHrLxZ4M1Lw5qI/0e+gaFm7oT91h7ggEfSvlLSvDGqan+zh8VPhLJAT4i0u4XUIrZfvTeWUb5B3DeTx/vr6134PF+0wLoP7LV/wDC3/XyPJqYZQx0avR3+9L/ACPK/gB8PtC8X634g8efEFnuvDXhuH7XeRyEsb24fLKrd2HBYj+IlQeCa7fxJ8ePHusTldAvD4Z0aH5Lay0tFQRIOgaQDrj0wPQVyPwH+MfhH4d+AvGOheMNEfWLa/MF5aWQQFbqVMKYnzwo4RsnjCtwTgG5L+2D8Rl1DbYaD4Ss9LBwumCyZk2/3S28Hp6AfSuqDaqylKlzdrvRK3TR6m+Kw9StaMKnKvL+kbvh749/EXR5wuoasviHT3G2ay1RFkWVT1G8DcP1Hsayvi98LvCPiH4byfGP4UWn2PT4m265oIx/oLHGZEXsuSMgfLghhgZFdTLF4N+N/wAK9U8deC9Ei8P+K9EUSaxotuQYp48E+bGAAOQrEEAH5WUjODTP2d9RST4k3fg6+Am0nxFp81pcwNyrkIWBx67fMH/Aq3qxpVKUsRQjyyjuvzv021TPOoVa+FrqhWd4y2/r9CP4a6/N8bv2fdU8B61Ibnxb4Th+26TdSHMtzbAYMbHqSMbD65jJ5BryUcjNbX7PVzc+Cv2xtM0YuxU3l3os3P3wA6jP/Ao0NT+PdMi0X4peI9JgXbFbalOkY9F3kgfkRXRlk+WpOitviXz3/wAzPO6KTjVXXR/oZ2h65q3hvX7bWtEvZLO+tm3RzR9vUEdCpHBB4Ir1Pxb4O8O/tG+Gp/FHhKC20f4lWUIe+0sMEj1RVGNyk/xejdRwr8YavHKu6Tq2paFrdtq+kXktne2ziSGeI4Kn+oPQg8EcGuzGYNV7Si7TWz/R+R5+Cx0sNLvF7r+upqfCP4wN4H+1/C/4pabcX3g2eRre5srqNvO0qXPLIv3gobkqOQfmXnIPsPxW8EWvhb9iHxDbaHq8OsaNNq9tqtlexMG327yRAbiOCQe44IweOlYniPw54e/aW8MvqekxWei/FGwgzNDny4dXjUY6+vTDHlehyuCPE9E+IniXwX4H8V/CLxVaXh0e+hltpNPuBtm027HzK6A9BvVSydD94c9fnp05uXKtGmnKP6r/AD6n1VN0q1q0dfP9D0v4GN9r/Y/+K+nRDMsM8FywHXbsQ/8AtJq86PWux/ZK1m0k+IXiHwBqcgS18U6TJbqD082MMQPrseT/AL5rltR0+60nV7rSr6No7q0me3lVhghkJU/qK9fLJWnVp+af3q36HiZ5B88J+Vv6+89D8XxPqv8AwT4ga2G46P4lD3AH8KsWAJ/7/pTfg+p8RfsUeO/D1h+8v9L1VNTeFOWaIrG2cd+I5P8Avmr3wW1XRtSXXvhX4plEejeK7Y26Of8AllcgYQj0J4x/tInrXmXh3WvGn7M3x8ubbU7HzzEDbX1mx2xalaMcq6E8c43Kexyp/iFcGIhKnWnFb35159fzuj0cFKOIwih5crO/+Ams2Wi/HzRZ76RUhuBJZiRjwryJhPzYAf8AAq84nfVfgX+1a+oa1o5vpdI1SW7SGU7RdQSF9siMQeSr5Dc4YYPQ17E3gv4V/Eyc698MPiJpOivOfNl0HWW8iS1c8kJzkDPoGA7HFdN8SfFPw60f4Pf2T8YNT8LfELxRaxlNNh03P2nphfMmRtyDPLN8uQOjGli8RTq1FOGrkrONnf8Ay6u+pOW0quHUqNSOl7p9DwD44/FkfG/x/o0+h+GLmzNtB9itoWIlubp3cEA7eOuAqjPUnvX3d8M/BL+Fvht4Q07Vdsmp6PpC2Tt12M4QyAH0ygH0FfIv7HPg681P4r3/AI2ktN1joto8UchX5XupQAqLnuE3H23L619zaPYy6do0Frc3Ul1cAbpp5DkyOTlj7DJOB2GB2rx8xnGCVCnol+v9fieqtdzL8e6HB4m+F/iDQLmMPHfadPBgjoTGcH6g4P4V8Q/sZaxNYftBzaaSdmpaRMjr23Rsjg/h8/5191+J9Si0fwVq+rTsFis7Ka4cnsEjZj/Kvgr9jqwmvf2k4bxVO2z0m5mkPpu2IP1epweuGqp7De6P0KoooryigooooAKKKKACiiigAooooAz9e0i21/wtqWhXgzb39rLay8Z+V0Kn9DX55fAzxFcfBz9qaLS/ET/ZYTPLoOpFzgJlwqufYSKjZ/ukmv0dr40/bD+EE6agPitoNnvt5EWDWo4x9wjCx3BHoRhGPbCH1Nell1SN5UZ7S/MmXc+y68Y+MOgaz4b8QWfxi8GQhtS0xPK1S1A+W7tO5YDrtHU9QMH+CuP/AGZPj/aeLNBtPAHi6/EfiSzQRWlxO2P7RiUcDJ6yqBgjqwG4ZOcfSrokkbI6hlYYIIyCPSsoueCre8r910a/4JnWpKtDl27Psz4A/aD8C+GLjwjofxo8C6bNZadr87pqdkGBjtbk55AH3dzLICOmcEAbqseFPjN8KdH/AGRL74e6p4Sln8QS288TAWqtHczOW2XDTZypXK+42ADtXtvjLRX+Dz6mreHo/Enwv11z9v0aQA/YJWwMpngISBjPcAZBAJ8jfwT+yjc3B1Mat43soydx0pcnH+yGKMcf8D/GvbjD2tNcqco3umtX6PrdbficsMXCHuVmoyW9/wA16lT9kO1ubHWfHHi29ymh2OhPb3Uz8I8hYOF9yFRjj/aHrWz+zlp3m/GFdeuCIrDRbCe8uZW4WMFCgyf+BMf+AmjV/F7eLNFsvhJ8HvCE2k+Hy+77HF81xeNnJeZsnC5AJLE5wMngCovir4g0j4MfBu5+EegX8N74v11Q3iC8tzkWsJH+pB7EqdoHXaWY43CumSlTpzjLSdTS3aO13+P4I421jMRCUPgh17vyOC+A0cvjP9tDStXhQ7H1K81hzj7qYkcZ/F0H41d+Ieoxar8W/E2owNuim1OdkI7qHKg/pXVfAvR3+F3wO8QfGTVY/J1LWIf7K8PxOMMyscmUD0LKCP8AZiJ/iFeYck5LFj3J6n3rsy2HNVnVWySivzf6HNndVe7SW+/+QUUUV7J4BZ0/Ub7SdVt9T0y7ltLy3cSQzxNtZGHcH/Oa9g1fRvD37TPhgEtZ6J8UdOgxHKfkh1aNR91v8kp7rwPFqmtLu6sL+G+sbmW2uYHEkU0LFXjYdGBHQ1x4vBrEJNO0ls/66HZg8bPDSutU90cNE3ib4cfEiGaS2m0vX9EvFk8mdcNHKhyAfVSO44KtxkGvpj4q6Zpvjzwdp3xx8Gxh9P1KNY9Ytk5ayuVwpLgdOcKx9Qp6Nmpruz8NftK+Fo9L1eW00X4m2EJWz1Irsi1NF52OB+o6qcsuRla8i+HXxA8UfAP4jan4Z8WaJNNpNw32bW9BuQDvUjHmR5+UttPB+668Z6EeKqlSnVUrWnHdd15fo++59NUhSx1C0Xo9vJlIEqwIJBByCDgivXYPHvgj4leE7bwl8btPnmmtV2WHieyH+lW+f7+Bk+5wwbHK55pnij4UWGtaB/wnnwdvR4j8Mz5d7OAlrmxPdCh+Ygeh+YehHNeSkFWZWBDKcEEYIPofSvWaoY+mmnt8mn+n5HziliMBU7fkzt739lH+12+0+Afij4S16xb5o1vZfImUejBd4z+A+lS6b+y5pXh+QX3xP+KPhzSdPjO57TSZPOuJR/dXcBgn2RjXAlVLZKqT64r174I/Bybx9ri63rNsYvDdrJ+8ONpvXH/LJT/d/vH8ByTjixGEeHg6lSt7q8lf/h/kenRzarWkqcKa5n56H0h8IbXRl8D2q+EfD7aH4ThyNNhmBE95/euZM8/Mc7ckk8sf4QPR6ZFFFBAkEEaRxRqFREGFUDgAAdBXGfE34peFfhX4RfWvEd4PNcFbSwiIM92+Puovp6seB3r4ybdap7i3+Z78E4xtJ3Z5d+158RIPDHwbbwhaTj+1fER8jYp+aO1UgyufQHhB67j6VzX7FHgeWw8Ia34+vYSrapKtlZkjGYYiS7D2Mhx/2zrwPTdP8cftPftByz3DNGbhle6nQFodLs1OAq59BkKOrOST3x+i2gaFpnhjwvYeH9GtltrCwgS3giX+FFGBn1PcnuSTXoYm2GoLDr4nqxrV3NKiiivJKCiiigAooooAKKKKACiiigAqK5tre8s5bS7gjngmQxyRSqGV1IwVIPBBBxipaKAPhr42/sq634Z1O48V/C62uL/Rw3ntpcDE3ViQc5i7yIDyMfOvvjNU/hx+2D4y8Kwx6P4705vEtpCfLN1v8m+iA4wxI2yEf7W1vUmvvGvGvjB4B+HWvSPdeJPhTq2tzGHzZNX0KFFnj5xgsrq7kDnBDDFetQxarpUq8ebz6mc2oLmMuy/as+BfiPS5bTWNUurCKdDHLbapp0jKykYKnYHUj8a8d1S8/ZQ0/V7jUE8aeIdStncvHpmm20mEH90O0YJHpls471PoH7Nvwa+IhkbwP8RdesbiMnzNN1CGJ54sdcoQrEe4JHvXVad+w74TiuFfVfHOuXkWeUt4IYCfxIaumE6ODk4xnKL6r+kYSpUsSlJpSR5V4h/aZttF0Ofw98FfCEHhGzm+STVbnEt9L7jqFPoWZyO2Kh+GfwHuNRgb4mfGiefRvCsb/aXiviwu9VcnO3afnCsepPzt0Awd1fVXh39n7wD4A0uW78E+GdNuPEUa5tdQ18vdFX7En+D6oAa+a/i5H8VD4l8/4lR3fDEWzqP9DUf9Mivyj8fm9a6sE4YubhSly9237z9P8+nYwxmJ+qU/dhf8l6lP4nfEW5+IHiOJoLYafoenp5GmacgAWGMYGSBxuIA6cAAAdMnhqKK+ppUoUoKEFZI+QqVJVZOc3dsKKKK0ICiiigCSCea2uY7i2mkhmiYPHJGxVkYHIII6EHvXsUms+Bvjz4ctfDXxOmj0PxdbJ5Om+KY0AWX0SYcDk9VOATypUnFeM0YzxjNcuKwkMQlfRrZrdf12OrC4uphpc0NuqNHVfCvxq/Zt8WtrFjNdWVs52rq2n/v7G7TPAkBGB/uuAR2Peuytv2ifh341CD4v/DGN74rtbWvD7+XI3uyFlP8A4830rc+Efiz4vySjQfCdk/iLSf8AVy2WpJ5lpEvcGRv9WPYE/wC6a9q1z9mL4V+L7OK81bwpBoOrSKGuG8PXLQxh+4AKhSPcoK+bxclhaiVZ+93i7P5rdfij6nDV4YynrHTzWh4Xp8n7Kl9qMF43xB8Q2FsHDSWF/aSAuP7u9Ysge4OfevapP2ofgH4Z0WGw0bXJJ7a3QRw2um6bNhVHQDcqgfnXEX37DnhaSctpvjzW7aPPCT20MxH4jbT9O/Yd8JRTq2q+ONdu4weUt4IYM/iQ1clfEYevb2tWTt0/pHRRw0KN3Tilc5vx1+21dT201p8PPDH2TIIGpawwZl91hQ4z/vMfpXmfg34S/Fz9oLxafE2vXd4ljMwE+v6qp27P7sEfG8DsFAQdyK+wPB/7Nvwg8GTpdWfhaPUrxDlbrV3N2yn1Ct8in3CivWFVUQKihVAwAOgFc7x1KirYaFn3ZvZvc5D4b/DXwx8LvBsfh7wzaFVJD3N1LgzXUmMF5G7n0A4A4ArsKKK8yUnJ80nqUFFFFSAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQB5r8Qvg54a8ZTHXLeaTQPEEPzx6vZHY2RzmQAjd9chvevHvAH7SmsaVK+k+NLaXXbK3JH9rWUf75UB273Xo69OeDzzk1618ffGK+E/g3fRQTiO/wBU/wBAt8H5gGH7xh9E3c+pFZf7PHw9t/DPwyTXL+0UanrcYlk8xeUt/wDlnHz2IO4+pb2Fe9QnFYJzxS5le0V187Pe34HkVoyeKUMO+V2vJ9PK67/iekeGfGfhfxjpovvDetWmoR4yyxP86ezIfmX8RWvdWlpf2klpe20NzBINrwzIHRh6EHg159r3wP8AAOs6kNVs7G40DUw24X2iTG0kz9F+X9Kc9lf+ALiK/D/EDxjF5TIVFzDcCLkdYsozHjg4bHPrXmulRk70ZO/Z/wCe35HcqlSK/exVu6/y/wCHMDxV+zX8PteZ7jSUufD9y3ObJt0OfeJsgf8AASK8i139lrxzYMz6JqelavFn5VZjbSH8Gyv/AI9Xp2l/tMaJrPjaz0DT/CGuyCeUxNJtVpUwDk+Sm5mxg5A56109/wDHPwbouoi08RWPiPRNxwsuo6TNEj/Q4Oa9aliM0wzULN+T1/4J51Sjl9dOV0vNaf8AAPk/Ufg78T9MdlufBOquB1a2QTj80JrAm8IeLLditx4W1uIjqHsJR/7LX6E6Fr+ieJtHTVdA1O21CzfgTW7hhnuD3B9jzWjx71quJK0XapTV/mv8zN5HSlrCbt8mfnLD4S8V3DAQeF9bkJ/u2Ep/9lrd0/4QfE7U3C23gjVkB6NcRiAfm5FffuPrUc9xb20DT3M0cMS8tJIwVR9SaUuJar0jTX4v/II5FTXxTZ8g6H+y5491BlbWb/StHiz8wMhuJB+C4X/x6vW/C37M/gDQ2SfWTdeILhecXbeXDn/rmvX/AIETXXar8Zfhho0zw3vjPTGlTqls5uD9P3YNdL4c8QWXijw5b65psd0tncgtC1zC0LSJ2cK3O09QT1HNceKzLHzjzTvGL7K347/idOHwODjK0bSfrf8AAu2VhZabYx2WnWcFpbRjCQwRhEUewHAqdmVELOwVQMkk4AFc34v8baT4OtLYXazXeoX0ot7DTbUBp7uU9FQdhyMscAd65u++Hmt+OsTfELX7mOwfDDw7o8phtlHpLL9+Y+v3V9BXmwo8y56rsn13b9F/S8zvlUt7lNXf5epJ4k+OXw08MXDW134hjvLlPvQachuSPYlflB9ia5SH9qf4dvNtl07xBCpOA7W0bDHrgPmu4sPg58L9NtvItvBGkMvrPD5zf99Pk1ynxF+AngPWPCl7d6LpdvoOp28LTRT2a7I2KqTtdPukHHUYI657V30P7OclCalr10/Jf8E46311Jyi4+mv5/wDDHpnhnxPofi/w7Drnh6/S8spcgOoKlWHVWU8qw7g1r184/sl22qDw54hvpWkXTJp4UgRvumVVPmEfgYwT7e1fR1cePw8cNXlSi7pHTg67r0Y1JKzYUVlr4g0x/GD+GI5ZH1CO0F7IixkrHGX2LuboCSDgdSFJrUrlcXHc6E09gooopDCiiigAooooAKKKKACiiigAooooAKZKrvA6RSeW5UhXxnaccHHen0UAfL3xi+DvxT8Ra23iCXVrfxNbQpsjtbaP7NLDHnJCRElWJ9Q2Scewr6U0h7aTQrNrJJUt/JURpLGY2VQMAFWAIIx0NXaK7MRjZ16cKc0vd2toc1HCwozlOP2t+oUh6Utcl8QL/wAYWvhia28GeG21a/uYnjWU3UcKW5IwGbcwLdSQB3HOK5qcOeSinb10N5y5IuR81/Be70fTfjd4m8VXdpqd3a2jXK28tjYS3QQySsdzeWp2/Ipxnrk16Z4q+MPhb4geHrvwV4J0S58VarqVvJHFbzQiCKPj/WFpSOVzuG3njqOtQ/s5eG9f8Etr+g+KNAv9NvLl4riGaRN0UyKpUgSLldwJzjOTu9jXMfGX4N6v4d8SP8R/h3HLGkcv2u4tbQYktJAcmaIDqh6lR054IJA+mqyw9bGuM3qkuV3916eXn2Z4NNV6WETitHfmVtfx/wAj0r4FfC7Vfht4a1A65exy3+pSRySW8Dbo4QikAbv4mO45I44AHTNeeftRx3eha3oOu6He3en3d+k0Fw1pcPEZigTZuCkA4DEZrvvg/wDG7SvH2nRaTrU0Fj4kRcNDnal2P78We/qnUdsivOv2q9XgHizwnpoIMlqkl5IvorSIBn6+W1Y4SNd5n+/XvO9+1rflsa4l0fqH7l6aW+/8zu/GuuX3wX+Adm/hzTprnUJzHFNeXTPOIpWjy88pJJJJXABIGSOwxXF+HPHnwQ8R6Ra3XxFu7/UdbaMfaZNejlniD4+bylQGJEznACg46819KOtte6eVnjjlt5k+ZJAGVlI6EHgjFeVaF8P/AII/EXR38Q6V4RsmheaSEtEHtzuRip+VGAAOMj1BB71y4bFUvZydWMk76yi9dejudFehU517Npq3wvbTqc14jX9nHxL4LvNF0vVvCOj3M0RWC+hgWN7dz0YcKT9Ca9k8K6l4cuvD1rYeHNbsNTt7KCOANaTpJtVVCjIUnHArzjWf2fvg5a2El1ewTaRAoy1w2pvGqfjIxFcZ8EvhrPpvxo1HxVoF7cyeEbZZbezvJ02NqQYAcDjcinPz4wxUY6nF1Y4evQk41Je7r73ftfu/66kU5VqVVKUI+9pp27nKWXxBgt/2xrjxF47mdbayurnT4CRlbJQWjjOB/COST6sWr68tbu1vrOO7srmG5t5BuSWFw6MPUEcGvH/iP+zx4f8AG2t3XiDTdSn0fVrkhpiEEsErAY3FOCGOBkg++M15Nc/CLxl4BdrLTviJc/bplLRaT4djuJLib3KKyqi/7bkDryelb1oYTHxg4T5ZJJWs7aGVKWIwkpKUOaLd73Pre8v7LTrRrrULyC0gXlpZ5BGq/UnArzPXvEr/ABS0e+8JeAJ5G064Bt9R8ShSLa3jP+sSEn/XSFcrx8q5yT2rwmw+Afxh8VXSXniCWO1OQwk1q+Nw/wD3wN/5HFepW/7PetarZxW/jX4na1fWyLtWw08C3gQegU5XH0UVj9UwmGak6ycl5Xt8lv8ANr5mv1jEV1ZUml62/wCG+5naR+M/hT8L/C9r4eTxHplpb2MWxLaKXzpTjqWVMksTkknqTXLxfGDxX8Q5zpvwm8KXCws2yTxBrCbLa3HdggJ3kemc+1b/AIe+APwv8OzrPH4fGoTKciTUpDOM/wC4fk/8dr0mC3gtbdLe2hjhiQYWONQqqPQAcCuSdbCwblBOcu8tvuW/zZ0RpV5JKTUV2W/3v9EYHg7wjb+E9JmR7ybUtUvJPtGoanc/627lxjcf7qgcKo4UcDvXR0UV585ynJyludkYqC5Y7BRRRUlBRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFAHi3j/APZy8NeKtVk1rQL1/D2pyN5jiGMPBI+c7tgIKt7qR64zWbb/ALMdhqUqXXjbxxrmt3QhWEOhEe1R0UM+9iBk45r3uivQjmuKjFQU9vS/37nHLL8PKTk47/d92xzd34XvZ/ACeGIPE+pwERfZ21ELE1y0eCuM7dobGBuAzxnrzXnOkfs0+E9HkMlp4o8WQseptb5bfd9dijNe1UVjTxtakmoStfc0nhaVRpzV7HA6T8GvAOl3a3dxpc2s3SHcs+tXL3zKfYSEqPqBXeqqqoVQAAMADtS0VjUrVKrvOTfqawpQpq0FYKp2eladp9xdT2VlBBLdy+dcSRoA0z9NzHqTjjnpVyiou1oVZBRRRSGFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFAH//Z";

// Medios de pago y condiciones comerciales fijas que se imprimen en toda
// cotización emitida.
const MEDIOS_PAGO_COTIZ = ["Transferencia bancaria", "Pago online"];
const RECARGO_PAGO_30_DIAS = {
  porcentaje: 30,
  texto: "Pagos a 30 días tienen un recargo del 30% sobre el valor cotizado (válido para clientes con antigüedad superior a un año y sujeto a evaluación crediticia).",
};

// Catálogo de equipos y planes que SOLO se cotizan (no viven en la tabla
// `productos` de Supabase porque no forman parte del flujo operativo de
// pedidos/DispatchTrack). ids con prefijo "eq-" para no chocar con las UUID
// reales de `productos`. Actualiza precios aquí cuando cambien.
const CATALOGO_EQUIPOS_COTIZ = [
  // Planes Equipos Eléctricos Aqua TrisQ: arriendo 18 meses, opción de compra
  // cuota 19, término anticipado acelera cuotas + costo pre-pago.
  { id: "eq-plan-2", codigo: "PLAN-R2", nombre: "Plan Recarga 2 — 2 Bidones 20L/mes (arriendo 18 meses)", precio_lista: 13990, grupo: "Planes equipos eléctricos" },
  { id: "eq-plan-3", codigo: "PLAN-R3", nombre: "Plan Recarga 3 — 3 Bidones 20L/mes (arriendo 18 meses)", precio_lista: 16990, grupo: "Planes equipos eléctricos" },
  { id: "eq-plan-4", codigo: "PLAN-R4", nombre: "Plan Recarga 4 — 4 Bidones 20L/mes (arriendo 18 meses)", precio_lista: 20990, grupo: "Planes equipos eléctricos" },
  { id: "eq-plan-5", codigo: "PLAN-R5", nombre: "Plan Recarga 5 — 5 Bidones 20L/mes (arriendo 18 meses)", precio_lista: 24490, grupo: "Planes equipos eléctricos" },
  { id: "eq-plan-6", codigo: "PLAN-R6", nombre: "Plan Recarga 6 — 6 Bidones 20L/mes (arriendo 18 meses)", precio_lista: 27990, grupo: "Planes equipos eléctricos" },
  { id: "eq-plan-7", codigo: "PLAN-R7", nombre: "Plan Recarga 7 — 7 Bidones 20L/mes (arriendo 18 meses)", precio_lista: 31490, grupo: "Planes equipos eléctricos" },
  { id: "eq-plan-8", codigo: "PLAN-R8", nombre: "Plan Recarga 8 — 8 Bidones 20L/mes (arriendo 18 meses)", precio_lista: 34990, grupo: "Planes equipos eléctricos" },
  { id: "eq-plan-9", codigo: "PLAN-R9", nombre: "Plan Recarga 9 — 9 Bidones 20L/mes (arriendo 18 meses)", precio_lista: 38490, grupo: "Planes equipos eléctricos" },
  { id: "eq-plan-10", codigo: "PLAN-R10", nombre: "Plan Recarga 10 — 10 Bidones 20L/mes (arriendo 18 meses)", precio_lista: 41990, grupo: "Planes equipos eléctricos" },

  // Equipos y kits
  { id: "eq-bomba-usb", codigo: "BOMBA-USB", nombre: "Bomba de agua USB", precio_lista: 14990, grupo: "Equipos y kits" },
  { id: "eq-disp-pedestal-compresor", codigo: "DISP-PED-COMP", nombre: "Dispensador Pedestal Compresor (negro)", precio_lista: 129990, grupo: "Equipos y kits" },
  { id: "eq-disp-pie-lb07b", codigo: "LB-07B", nombre: "Dispensador de Pie Compresor LB-07B (gris)", precio_lista: 109990, grupo: "Equipos y kits" },
  { id: "eq-disp-bidon-oculto", codigo: "DISP-BIDON-OCULTO", nombre: "Dispensador Pedestal Bidón Oculto + 2 Bidones 20L", precio_lista: 189990, grupo: "Equipos y kits" },
  { id: "eq-kit-hogar-2", codigo: "KH2", nombre: "Kit Hogar 2 — Dispensador básico + 2 Bidones PET 20L (agua incluida)", precio_lista: 13490, grupo: "Equipos y kits" },
];

// RUT chileno: valida formato y dígito verificador (acepta con o sin puntos, con guion).
function rutValido(rutSucio) {
  const r = String(rutSucio || "").replace(/\./g, "").replace(/-/g, "").trim().toUpperCase();
  if (!/^\d{7,8}[0-9K]$/.test(r)) return false;
  const cuerpo = r.slice(0, -1);
  const dv = r.slice(-1);
  let suma = 0, mult = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const resto = 11 - (suma % 11);
  const dvEsperado = resto === 11 ? "0" : resto === 10 ? "K" : String(resto);
  return dv === dvEsperado;
}

// Comunas de la Región Metropolitana (52), con la grafía canónica. Se usa como
// lista fija en el formulario de domicilio para evitar variantes ("providencia"
// vs "Providencia") en el origen.
const COMUNAS_RM = [
  "Alhué", "Buin", "Calera de Tango", "Cerrillos", "Cerro Navia", "Colina",
  "Conchalí", "Curacaví", "El Bosque", "El Monte", "Estación Central",
  "Huechuraba", "Independencia", "Isla de Maipo", "La Cisterna", "La Florida",
  "La Granja", "La Pintana", "La Reina", "Lampa", "Las Condes", "Lo Barnechea",
  "Lo Espejo", "Lo Prado", "Macul", "Maipú", "María Pinto", "Melipilla", "Ñuñoa",
  "Padre Hurtado", "Paine", "Pedro Aguirre Cerda", "Peñaflor", "Peñalolén",
  "Pirque", "Providencia", "Pudahuel", "Puente Alto", "Quilicura",
  "Quinta Normal", "Recoleta", "Renca", "San Bernardo", "San Joaquín",
  "San José de Maipo", "San Miguel", "San Pedro", "San Ramón", "Santiago",
  "Talagante", "Tiltil", "Vitacura",
];

// Centroides aproximados (lat, lng) de las comunas de la RM, para los PIN del mapa.
const COMUNA_COORDS = {
  "Alhué": [-34.029, -71.101], "Buin": [-33.733, -70.741], "Calera de Tango": [-33.636, -70.761],
  "Cerrillos": [-33.496, -70.718], "Cerro Navia": [-33.422, -70.737], "Colina": [-33.202, -70.675],
  "Conchalí": [-33.385, -70.675], "Curacaví": [-33.409, -71.139], "El Bosque": [-33.562, -70.675],
  "El Monte": [-33.680, -70.983], "Estación Central": [-33.461, -70.696], "Huechuraba": [-33.368, -70.639],
  "Independencia": [-33.417, -70.665], "Isla de Maipo": [-33.751, -70.899], "La Cisterna": [-33.538, -70.662],
  "La Florida": [-33.523, -70.599], "La Granja": [-33.540, -70.627], "La Pintana": [-33.583, -70.634],
  "La Reina": [-33.445, -70.538], "Lampa": [-33.287, -70.880], "Las Condes": [-33.409, -70.550],
  "Lo Barnechea": [-33.350, -70.518], "Lo Espejo": [-33.523, -70.688], "Lo Prado": [-33.444, -70.727],
  "Macul": [-33.492, -70.598], "Maipú": [-33.511, -70.758], "María Pinto": [-33.516, -71.139],
  "Melipilla": [-33.687, -71.215], "Ñuñoa": [-33.457, -70.598], "Padre Hurtado": [-33.574, -70.816],
  "Paine": [-33.808, -70.741], "Pedro Aguirre Cerda": [-33.487, -70.675], "Peñaflor": [-33.609, -70.877],
  "Peñalolén": [-33.489, -70.551], "Pirque": [-33.639, -70.549], "Providencia": [-33.431, -70.609],
  "Pudahuel": [-33.442, -70.747], "Puente Alto": [-33.611, -70.576], "Quilicura": [-33.367, -70.729],
  "Quinta Normal": [-33.428, -70.700], "Recoleta": [-33.403, -70.642], "Renca": [-33.404, -70.729],
  "San Bernardo": [-33.592, -70.700], "San Joaquín": [-33.497, -70.628], "San José de Maipo": [-33.644, -70.354],
  "San Miguel": [-33.497, -70.651], "San Pedro": [-33.897, -71.460], "San Ramón": [-33.538, -70.645],
  "Santiago": [-33.449, -70.669], "Talagante": [-33.664, -70.928], "Tiltil": [-33.088, -70.929],
  "Vitacura": [-33.390, -70.576],
};

// Normaliza un nombre de comuna para buscar sus coordenadas (sin acentos / minúsculas).
function claveComuna(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}
const COORDS_POR_CLAVE = Object.fromEntries(
  Object.entries(COMUNA_COORDS).map(([nom, xy]) => [claveComuna(nom), xy])
);

// Convierte cualquier error capturado (Error normal, PostgrestError de Supabase,
// fallo de red, u objeto/array inesperado) en un texto corto y legible para la UI.
// Nunca debe mostrarse JSON crudo ni datos de tablas al usuario, así que si el
// mensaje no es un string razonable, se descarta y se usa el texto de respaldo.
function mensajeError(e, fallback) {
  if (!e) return fallback;
  if (typeof e === "string") return e.length < 200 ? e : fallback;
  const msg = e.message || e.details || e.hint || "";
  if (typeof msg === "string" && msg && msg.length < 200 && !/^[\[{]/.test(msg.trim())) {
    return msg;
  }
  return fallback;
}

// Mapa de la Región Metropolitana con un PIN por comuna, dimensionado por nº de pedidos.
// Carga Leaflet desde CDN en tiempo de ejecución (sin dependencias en el repo).
function MapaComunasRM({ comunas }) {
  const cont = useRef(null);
  const mapRef = useRef(null);
  const [listo, setListo] = useState(typeof window !== "undefined" && !!window.L);

  // Carga de Leaflet (CSS + JS) una sola vez.
  useEffect(() => {
    if (typeof window === "undefined" || window.L) { setListo(!!(typeof window !== "undefined" && window.L)); return; }
    if (!document.getElementById("leaflet-css")) {
      const css = document.createElement("link");
      css.id = "leaflet-css"; css.rel = "stylesheet";
      css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(css);
    }
    let js = document.getElementById("leaflet-js");
    const onReady = () => setListo(true);
    if (!js) {
      js = document.createElement("script");
      js.id = "leaflet-js"; js.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      js.onload = onReady;
      document.head.appendChild(js);
    } else {
      js.addEventListener("load", onReady);
      if (window.L) onReady();
    }
    return () => { js && js.removeEventListener && js.removeEventListener("load", onReady); };
  }, []);

  // Dibujo / actualización de los marcadores.
  useEffect(() => {
    if (!listo || !window.L || !cont.current) return;
    const L = window.L;
    if (!mapRef.current) {
      mapRef.current = L.map(cont.current, { scrollWheelZoom: false }).setView([-33.55, -70.66], 10);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18, attribution: "© OpenStreetMap",
      }).addTo(mapRef.current);
    }
    const map = mapRef.current;
    // Limpia marcadores previos.
    if (map._aqLayer) { map.removeLayer(map._aqLayer); }
    const grupo = L.layerGroup().addTo(map);
    map._aqLayer = grupo;

    const conCoords = (comunas || [])
      .map((c) => ({ ...c, xy: COORDS_POR_CLAVE[claveComuna(c.comuna)] }))
      .filter((c) => c.xy);
    const maxK = Math.max(1, ...conCoords.map((c) => c.count));
    const puntos = [];
    conCoords.forEach((c) => {
      const r = 8 + Math.round((Math.sqrt(c.count) / Math.sqrt(maxK)) * 22); // 8–30 px
      const mk = L.circleMarker(c.xy, {
        radius: r, color: "#1f3b73", weight: 2, fillColor: "#34a07a", fillOpacity: 0.7,
      }).addTo(grupo);
      mk.bindTooltip(`${c.comuna} · ${c.count} ped.`, { direction: "top" });
      mk.bindPopup(`<strong>${c.comuna}</strong><br/>${c.count} pedido(s)`);
      puntos.push(c.xy);
    });
    if (puntos.length) {
      try { map.fitBounds(L.latLngBounds(puntos).pad(0.2)); } catch { /* noop */ }
    }
    setTimeout(() => map.invalidateSize(), 80);
  }, [listo, comunas]);

  return (
    <div>
      <div ref={cont} className="aq-mapa" />
      {!listo && <p className="aq-muted" style={{ marginTop: 8 }}>Cargando mapa…</p>}
    </div>
  );
}

const CLP = (n) => {
  const v = Number(n) || 0;
  return (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("es-CL", { maximumFractionDigits: 0 });
};

// Mensaje que ve el operador y que se envía por correo al cliente.
function mensajeConfirmacion(guia, nombreCliente) {
  const nombre = (nombreCliente || "").trim();
  return `¡Hola! 👋
Tu Pedido N° ${guia} ha sido ingresado a nuestra agenda y se encuentra programado para despacho el día de mañana. 🚚💧

📦 Sigue tu pedido en tiempo real ingresando tu N° de pedido (${guia}) aquí:
https://aquatrisq.dispatchtrack.com/widget/y5BFZ8SR5zDTonHzOuStvQ

📲 Síguenos en Instagram @aquatrisq y no olvides etiquetarnos cuando recibas tu pedido. ¡Nos encanta conocer tu experiencia y ver cómo disfrutas nuestros productos! 💦💙

🟡 Información Importante:
• Si solicitaste recargas, recuerda tener disponibles para intercambio la misma cantidad de bidones.
• Las fechas de despacho podrían sufrir modificaciones por motivos operacionales. En caso de cualquier cambio, te informaremos oportunamente por este mismo medio.

💳 Para tu comodidad, también puedes realizar el pago de forma rápida y segura a través de nuestro enlace de pago:
https://pay.sumup.com/b2c/Q4EFMRBM

📝 Importante al momento de pagar:
• Ingresa el monto correspondiente a tu pedido.
• En el campo "Tu nombre completo", por favor escribe tu nombre junto con el número de pedido o factura (${nombre} - N° ${guia}).

Una vez realizado el pago, agradeceremos nos envíes el comprobante por este mismo medio para actualizar nuestros registros.

¡Muchas gracias por preferirnos!
Saludos, Equipo TrisQ 💧`;
}

// Email válido (mismo criterio que la normalización de la base).
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/;
const emailValido = (e) => !!e && EMAIL_RE.test(String(e).trim());

// Precio sugerido de un producto según su modo de descuento por volumen.
function precioSugerido(prod, cantidad, tramos) {
  if (!prod) return 0;
  const base = prod.precio_lista || 0;
  const modo = prod.modo_descuento_volumen || "ninguno";
  if (modo === "tramos") {
    const delProd = tramos
      .filter((t) => t.producto_id === prod.id)
      .sort((a, b) => Number(a.cantidad_min) - Number(b.cantidad_min));
    const m = delProd.find(
      (t) =>
        cantidad >= Number(t.cantidad_min) &&
        (t.cantidad_max == null || cantidad <= Number(t.cantidad_max))
    );
    return m ? m.precio_unit : base;
  }
  if (modo === "porcentaje") {
    const umbral = prod.desc_volumen_umbral;
    const pct = prod.desc_volumen_pct;
    if (umbral != null && pct != null && cantidad >= Number(umbral)) {
      return Math.round(base * (1 - Number(pct) / 100));
    }
    return base;
  }
  return base;
}

// Estado de entrega legible a partir del retorno de DispatchTrack (fila dt_entregas).
// status: 1 = pendiente/en ruta, 2 = gestionado. El substatus indica el resultado
// (p.ej. "Venta" = entregado con venta, o un motivo de no entrega). Si no hay fila
// de entrega, caemos al estado de sincronización del pedido.
function estadoEntregaDT(entrega, pedido) {
  if (entrega) {
    const sub = (entrega.substatus || "").toString();
    const gestionado = !!entrega.gestionado_en || Number(entrega.status) >= 2;
    if (gestionado) {
      const noEntrega = /no entreg|fallid|rechaz|sin morador|sin moradores|error|ausente|fuera horario/i.test(sub);
      if (noEntrega) return { label: "No entregado" + (sub ? " · " + sub : ""), cls: "bad" };
      return { label: "Entregado" + (sub ? " · " + sub : ""), cls: "ok" };
    }
    return { label: "En ruta / pendiente", cls: "warn" };
  }
  if (pedido && pedido.estado_sync === "enviado_dt") return { label: "En DT", cls: "warn" };
  return { label: "Pendiente", cls: "warn" };
}

// Respuestas del formulario del chofer, extraídas del payload crudo (raw.evaluation_answers
// o raw.form_answers). Defensivo ante el nombre de la llave del valor.
function answersFromRaw(entrega) {
  if (!entrega || !entrega.raw) return [];
  const raw = entrega.raw;
  const arr = raw.evaluation_answers || raw.form_answers || raw.end_form_answers || [];
  if (!Array.isArray(arr)) return [];
  return arr
    .map((a) => {
      const name = a.name || a.question || a.label || "";
      let val = a.value;
      if (val === undefined || val === null || val === "") val = a.answer ?? a.text ?? a.option ?? a.selected ?? a.url ?? "";
      if (Array.isArray(val)) val = val.join(", ");
      if (val && typeof val === "object") val = val.url || val.name || JSON.stringify(val);
      return { name, val: val == null ? "" : String(val) };
    })
    .filter((x) => x.name && x.val !== "");
}

// Formulario simplificado (dic-2026): "¿Cómo se pagó?" reemplaza a Pago + Medio Pago.
// Valores: "Ya estaba pagado" | "Transferencia" | "Efectivo" | "Tarjeta" |
// "No pagó (por cobrar)" | "Sin cobro". Se leen ambos formatos (antiguo y nuevo).
function comoSePagoDT(entrega) {
  const a = answersFromRaw(entrega).find((x) => /c[oó]mo se pag/i.test(x.name));
  return a ? a.val : null;
}
// ¿El chofer marcó "Pago = No" en el formulario de entrega? (= entregado sin pagar)
function respPago(entrega) {
  const nuevo = comoSePagoDT(entrega);
  if (nuevo != null) return /no pag/i.test(nuevo) ? "No" : "Sí";
  const a = answersFromRaw(entrega).find((x) => x.name.trim().toLowerCase() === "pago");
  return a ? a.val : null;
}
// Medio de pago informado por el chofer (formato antiguo o nuevo).
function medioPagoDT(entrega) {
  const nuevo = comoSePagoDT(entrega);
  if (nuevo != null) return /no pag|ya estaba|sin cobro/i.test(nuevo) ? null : nuevo;
  const a = answersFromRaw(entrega).find((x) => /medio.*pago/i.test(x.name));
  return a ? a.val : null;
}
function esPagoNo(entrega) {
  const v = respPago(entrega);
  return v != null && /^\s*no\s*$/i.test(String(v));
}
function montoEntrega(entrega) {
  const a = answersFromRaw(entrega).find((x) => /monto (venta|cobrado)/i.test(x.name));
  if (!a) return 0;
  const n = Number(String(a.val).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
// Compra Proveedor: substatus = "Compra Proveedor".
// Desde nov-2026 el formulario de DT ya no trae "Monto Factura": la deuda se calcula con las
// cantidades (Bidones Nuevos 20/12 Lts, Recarga 20 Lts, Recarga 10/12 Lts) × precio vigente del
// proveedor a la fecha de la compra (tabla precios_proveedor). Los cierres antiguos que sí traen
// "Monto Factura" conservan ese monto digitado.
function esCompraProveedor(entrega) {
  if (!entrega) return false;
  const sub = (entrega.substatus || "").trim();
  return sub === "Compra Proveedor";
}
// Precio general de respaldo (si la tabla aún no carga o no tiene fila).
const PRECIO_BASE_PROV = { recarga_20: 600, recarga_1012: 300, bidon_nuevo_20: 2200, bidon_nuevo_12: 2000 };
const CAMPOS_PRECIO_PROV = [
  { k: "recarga_20", label: "Recarga 20 L", corto: "rec. 20L" },
  { k: "recarga_1012", label: "Recarga 10/12 L", corto: "rec. 10/12L" },
  { k: "bidon_nuevo_20", label: "Bidón nuevo 20 L", corto: "bid. nuevo 20L" },
  { k: "bidon_nuevo_12", label: "Bidón nuevo 12 L", corto: "bid. nuevo 12L" },
];
// Proveedores de compra vigentes (lista desplegable). El valor guardado es el mismo nombre
// que usa DispatchTrack, para cruzar con la deuda y los precios; la etiqueta es lo que ve el usuario.
// Para sumar un proveedor nuevo, agregarlo aquí.
const PROVEEDORES_COMPRA = [
  { value: "699-1 - Aguas Altas", label: "Aguas Altas" },
  { value: "111-4 - AguaFine", label: "Fine" },
  { value: "205-1 - DALI", label: "Dalí" },
  { value: "Cubita", label: "Cubita" },
];
// Proveedores recurrentes (agua): tienen su propia tarjeta en Pagos a proveedor.
// Todo lo demás (estacionamientos, lavados, revisión técnica…) va agrupado en "Otros proveedores".
const RE_PROV_RECURRENTE = /aguas\s*altas|fine|dal[ií]|cubita/i;
const CATEGORIAS_OTROS = [
  { cat: "Estacionamiento", re: /estacionam|parqu[ií]metro|parking/i },
  { cat: "Lavado", re: /lavado|lava\s*auto|car\s*wash/i },
  { cat: "Revisión técnica", re: /revisi[oó]n\s*t[eé]cnica|plant[a]?\s*de\s*revisi/i },
  { cat: "Neumáticos y vulcanización", re: /vulcaniz|neum[aá]tic|rueda|pinchad/i },
  { cat: "Combustible", re: /combustible|bencin|di[eé]sel|petr[oó]leo|copec|shell|petrobras|aramco/i },
  { cat: "Peajes y TAG", re: /peaje|autopista|\btag\b/i },
  { cat: "Mantención y taller", re: /mantenci|taller|mec[aá]nic|repuesto|aceite/i },
  { cat: "Ajustes de caja", re: /ajuste de caja/i },
];
function categoriaOtroProveedor(d) {
  const txt = `${d.proveedor || ""} ${d.detalleCompra || ""}`;
  return (CATEGORIAS_OTROS.find((c) => c.re.test(txt)) || { cat: "Otros gastos" }).cat;
}
// Desplegable de proveedor. Si una compra antigua trae un proveedor que ya no está vigente,
// se muestra igual (marcado) para no perder el dato al editar.
function SelectProveedorCompra({ value, onChange }) {
  const v = String(value || "");
  const fuera = v && !PROVEEDORES_COMPRA.some((p) => p.value === v);
  return (
    <select value={v} onChange={(e) => onChange(e.target.value)}>
      <option value="">— Selecciona proveedor —</option>
      {PROVEEDORES_COMPRA.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
      {fuera && <option value={v}>{v} (no vigente)</option>}
    </select>
  );
}
const COMPRA_VACIA = { proveedor: "", recarga_20: 0, recarga_1012: 0, bidon_nuevo_20: 0, bidon_nuevo_12: 0 };
// Cantidades de compra registradas en la app (columnas compra_* de pedidos).
function compraDePedido(p) {
  return {
    proveedor: p?.compra_proveedor || "",
    recarga_20: Number(p?.compra_recarga_20) || 0,
    recarga_1012: Number(p?.compra_recarga_1012) || 0,
    bidon_nuevo_20: Number(p?.compra_bidon_nuevo_20) || 0,
    bidon_nuevo_12: Number(p?.compra_bidon_nuevo_12) || 0,
  };
}
function compraTieneCantidades(c) {
  return CAMPOS_PRECIO_PROV.some(({ k }) => Number(c?.[k]) > 0);
}
function esLineaCompra(l) {
  return String(l?.codigo || "").toUpperCase() === "CP1" || /^compra$/i.test(String(l?.nombre || "").trim());
}
// Logística inversa: línea RBV · Retiro bidones vacíos (sin cobro, no suma a ventas ni meta).
function esLineaRetiro(l) {
  return String(l?.codigo || "").toUpperCase() === "RBV";
}
let PRECIOS_PROV = []; // filas de precios_proveedor (proveedor '*' = general)
let _preciosProvPromise = null;
async function cargarPreciosProveedor(forzar = false) {
  if (_preciosProvPromise && !forzar) return _preciosProvPromise;
  _preciosProvPromise = (async () => {
    try {
      const { data, error } = await supabase.from("precios_proveedor").select("*").order("vigente_desde", { ascending: false }).order("id", { ascending: false });
      if (!error) PRECIOS_PROV = data || [];
    } catch { /* se usa PRECIO_BASE_PROV */ }
    return PRECIOS_PROV;
  })();
  return _preciosProvPromise;
}
// Precio vigente de un campo para un proveedor a una fecha (YYYY-MM-DD). Nulo en el proveedor → general.
function precioProveedor(proveedor, campo, fecha) {
  const f = fecha || "9999-12-31";
  const fila = (prov) => PRECIOS_PROV.find((r) => r.proveedor === prov && String(r.vigente_desde) <= f && r[campo] != null);
  const r = fila(proveedor) || fila("*");
  return r ? Number(r[campo]) || 0 : PRECIO_BASE_PROV[campo];
}
function cantidadesCompraProveedor(entrega) {
  const c = { recarga_20: 0, recarga_1012: 0, bidon_nuevo_20: 0, bidon_nuevo_12: 0 };
  answersFromRaw(entrega).forEach((a) => {
    const nm = (a.name || "").toLowerCase();
    const n = Number(String(a.val).replace(/[^\d.-]/g, ""));
    if (!Number.isFinite(n)) return;
    if (/bid[oó]n(es)?\s*nuevos?/.test(nm)) {
      if (/12\s*l/.test(nm)) c.bidon_nuevo_12 += n; else c.bidon_nuevo_20 += n; // "Bidones Nuevos" antiguo = 20 L
    } else if (/^\s*recarga\s*20/.test(nm)) c.recarga_20 += n;
    else if (/^\s*recarga\s*1[02]/.test(nm)) c.recarga_1012 += n;
  });
  return c;
}
// Detalle del monto: { monto, origen: "factura" | "calculado", cant, precios }
function detalleMontoProveedor(entrega) {
  const cant = cantidadesCompraProveedor(entrega);
  const a = answersFromRaw(entrega).find((x) => /monto factura/i.test(x.name));
  if (a) {
    const n = Number(String(a.val).replace(/[^\d.-]/g, ""));
    return { monto: Number.isFinite(n) ? n : 0, origen: "factura", cant, precios: null };
  }
  const d = parseFechaDT(entrega?.gestionado_en) || parseFechaDT(entrega?.arrived_at);
  const fecha = d ? d.toLocaleDateString("en-CA", { timeZone: "America/Santiago" }) : null;
  const prov = nombreProveedor(entrega);
  const precios = {};
  let monto = 0;
  CAMPOS_PRECIO_PROV.forEach(({ k }) => {
    precios[k] = precioProveedor(prov, k, fecha);
    monto += (cant[k] || 0) * precios[k];
  });
  return { monto, origen: "calculado", cant, precios };
}
function montoCompraProveedor(entrega) {
  return detalleMontoProveedor(entrega).monto;
}
// "20 rec. 20L × $600 · 5 bid. nuevo 20L × $2.200" (o "monto digitado" en cierres antiguos).
function textoCantProv(d) {
  if (d?.detalleCompra) return d.detalleCompra;
  if (!d || !d.cant) return "";
  const fmt = (n) => "$" + Number(n || 0).toLocaleString("es-CL");
  const partes = CAMPOS_PRECIO_PROV.filter(({ k }) => d.cant[k] > 0)
    .map(({ k, corto }) => `${d.cant[k]} ${corto}` + (d.precios ? ` × ${fmt(d.precios[k])}` : ""));
  if (d.origenMonto === "factura") return partes.length ? partes.join(" · ") + " · monto digitado" : "monto digitado";
  return partes.length ? partes.join(" · ") : "sin cantidades";
}
// Rendición Efectivo: substatus = "Compra", campo "Tipo Compra" = "Rendición Efectivo"
// Monto: campo "Monto Compra"
function esRendicionEfectivo(entrega) {
  if (!entrega) return false;
  const sub = (entrega.substatus || "").trim();
  if (sub !== "Compra") return false;
  const a = answersFromRaw(entrega).find((x) => /tipo compra/i.test(x.name));
  return a ? /rendici[oó]n efectivo/i.test(a.val) : false;
}
function montoRendicion(entrega) {
  const a = answersFromRaw(entrega).find((x) => /monto compra/i.test(x.name));
  if (!a) return 0;
  const n = Number(String(a.val).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
// Efectivo Recaudado: substatus = "Venta", Pago = "Sí", Medio Pago = "Efectivo"
// Monto: campo "Monto Venta"
function esEfectivoRecaudado(entrega) {
  if (!entrega) return false;
  if ((entrega.substatus || "").trim() !== "Venta") return false;
  const pago = respPago(entrega);
  if (!pago || !/^\s*s[íi]\s*$/i.test(String(pago))) return false;
  const medio = medioPagoDT(entrega);
  return medio ? /efectivo/i.test(String(medio)) : false;
}
function montoEfectivoRecaudado(entrega) {
  const a = answersFromRaw(entrega).find((x) => /monto (venta|cobrado)/i.test(x.name));
  if (!a) return 0;
  const n = Number(String(a.val).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
// ── Caja del chofer: Compra operativa, Estado de factura y Proveedor ──
// "Tipo Compra" de una compra (substatus = "Compra"). Ej.: "Combustible", "Insumos", "Rendición Efectivo".
function tipoCompra(entrega) {
  const a = answersFromRaw(entrega).find((x) => /tipo compra/i.test(x.name));
  return a && a.val ? String(a.val).trim() : "";
}
// Compra operativa (substatus = "Compra") que NO es Rendición Efectivo. Monto: campo "Monto Compra".
function esCompraNoRendicion(entrega) {
  if (!entrega) return false;
  if ((entrega.substatus || "").trim() !== "Compra") return false;
  return !esRendicionEfectivo(entrega);
}
function montoCompra(entrega) {
  const a = answersFromRaw(entrega).find((x) => /monto compra/i.test(x.name));
  if (!a) return 0;
  const n = Number(String(a.val).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
// Estado de pago de una "Compra Proveedor": en DispatchTrack el campo se llama
// "Estado de Pago" (a veces "Estado De Pago") y toma "Pagado" | "Pendiente".
// Toleramos también la grafía "Estado Factura" por si conviviera en formularios antiguos.
function estadoPagoProveedor(entrega) {
  const a = answersFromRaw(entrega).find((x) => /estado\s*(de\s*)?(pago|factura)/i.test(x.name));
  return a && a.val ? String(a.val).trim() : "";
}
function esCompraProvPagada(entrega) {
  return esCompraProveedor(entrega) && /pagad/i.test(estadoPagoProveedor(entrega));
}
function esCompraProvPendiente(entrega) {
  return esCompraProveedor(entrega) && /pendient/i.test(estadoPagoProveedor(entrega));
}
// Nombre del proveedor (campo "Proveedor" / "Prooveedor" — toleramos ambas grafías).
function nombreProveedor(entrega) {
  // Solo el campo cuyo nombre es exactamente "Proveedor"/"Prooveedor" (no "Encargado Proveedor que Entrega").
  const ans = answersFromRaw(entrega);
  const a = ans.find((x) => /^\s*pro+veedor\s*$/i.test(x.name)) || ans.find((x) => /^\s*pro+veedor/i.test(x.name));
  return a && a.val ? String(a.val).trim() : "Proveedor sin nombre";
}


// ── Guía de despacho electrónica (subestado DT "Venta con Guía") ──
// Se adjunta el PDF de la guía al pedido. Al cerrar la entrega en DispatchTrack como
// "Venta con Guía" (nombre, RUT, firma y comentarios de quien recibe), la función
// recepcion-guia envía el comprobante de recepción a los correos indicados, con copia a info@.
function GuiaDespachoBox({ pedidoId }) {
  const [p, setP] = useState(null);
  const [num, setNum] = useState("");
  const [correos, setCorreos] = useState("");
  const [archivo, setArchivo] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    let vivo = true;
    supabase.from("pedidos")
      .select("id, numero_guia, guia_despacho_numero, guia_despacho_url, recepcion_correos, recepcion_enviada_at, recepcion_estado, recepcion_error")
      .eq("id", pedidoId).single()
      .then(({ data }) => {
        if (!vivo || !data) return;
        setP(data);
        setNum(data.guia_despacho_numero || "");
        setCorreos((data.recepcion_correos || []).join(", "));
      });
    return () => { vivo = false; };
  }, [pedidoId]);
  if (!p) return null;
  async function guardar() {
    setGuardando(true); setMsg(null);
    try {
      const patch = {
        guia_despacho_numero: num.trim() || null,
        recepcion_correos: correos.split(/[,;\s]+/).map((x) => x.trim()).filter((x) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(x)),
      };
      if (!patch.recepcion_correos.length) patch.recepcion_correos = null;
      if (archivo) {
        const path = `GUIA-${p.numero_guia}-${Date.now()}.pdf`;
        const up = await supabase.storage.from("documentos-facturas")
          .upload(path, archivo, { upsert: false, contentType: archivo.type || "application/pdf" });
        if (up.error) throw up.error;
        patch.guia_despacho_url = path;
      }
      const { error } = await supabase.from("pedidos").update(patch).eq("id", p.id);
      if (error) throw error;
      setP({ ...p, ...patch }); setArchivo(null);
      setMsg({ ok: true, t: "Guía guardada. El chofer debe cerrar la entrega como \"Venta con Guía\"." });
    } catch (e) {
      setMsg({ ok: false, t: "No se pudo guardar la guía: " + (e?.message || e) });
    } finally { setGuardando(false); }
  }
  async function verGuia() {
    const { data, error } = await supabase.storage.from("documentos-facturas").createSignedUrl(p.guia_despacho_url, 60);
    if (!error && data?.signedUrl) window.open(data.signedUrl, "_blank");
  }
  return (
    <div className="aq-modal-cobro" style={{ background: "#f0f9ff", borderColor: "#bae6fd" }}>
      <strong>📄 Guía de despacho</strong>
      <p className="aq-mini" style={{ margin: "4px 0 8px" }}>
        Al cerrar como <b>Venta con Guía</b> en DispatchTrack se envía el comprobante de recepción (nombre, RUT, firma) con la guía adjunta, con copia a info@.
      </p>
      <label className="aq-mini">N° guía</label>
      <input style={{ width: "100%", padding: "8px 10px", border: "1px solid #cbd5e1", borderRadius: 8, fontSize: 14, boxSizing: "border-box" }} value={num} onChange={(e) => setNum(e.target.value)} placeholder="Ej: 1234" />
      <label className="aq-mini" style={{ marginTop: 6, display: "block" }}>PDF de la guía</label>
      <input type="file" accept="application/pdf" onChange={(e) => setArchivo(e.target.files?.[0] || null)} />
      {p.guia_despacho_url && <button className="aq-link" style={{ display: "block", marginTop: 4 }} onClick={verGuia}>Ver guía cargada</button>}
      <label className="aq-mini" style={{ marginTop: 6, display: "block" }}>Enviar recepción a (si queda vacío, al correo del cliente)</label>
      <input style={{ width: "100%", padding: "8px 10px", border: "1px solid #cbd5e1", borderRadius: 8, fontSize: 14, boxSizing: "border-box" }} value={correos} onChange={(e) => setCorreos(e.target.value)} placeholder="correo@cliente.cl" />
      <button className="aq-btn" style={{ marginTop: 8, width: "100%" }} disabled={guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar guía"}</button>
      {msg && <div className={"aq-result " + (msg.ok ? "ok" : "bad")} style={{ marginTop: 6 }}>{msg.t}</div>}
      {p.recepcion_enviada_at && <p className="aq-mini" style={{ marginTop: 6 }}>✓ Recepción enviada el {new Date(p.recepcion_enviada_at).toLocaleString("es-CL")}</p>}
      {p.recepcion_estado === "error" && <p className="aq-mini" style={{ marginTop: 6, color: "#b91c1c" }}>⚠ Error al enviar la recepción: {p.recepcion_error}</p>}
    </div>
  );
}

// ── Gestión de facturas y bidones pendientes (formulario "Recepción Pedido", substatus Venta) ──
// ¿La fila de dt_entregas ya fue cerrada por el chofer? (mismo criterio que estadoEntregaDT).
function entregaGestionada(entrega) {
  return !!entrega && (!!entrega.gestionado_en || Number(entrega.status) >= 2);
}
// Campo "Tipo de Documento" (obligatorio en substatus Venta). Alternativas configuradas en DT:
// "Boleta / Voucher" | "Factura / Guia Despacho".
function tipoDocumentoEntregaDT(entrega) {
  const a = answersFromRaw(entrega).find((x) => /^tipo\s*de\s*documento$/i.test(x.name.trim()));
  return a && a.val ? String(a.val).trim() : "";
}
// Pedido cerrado con subestado "Venta" cuyo Tipo de Documento indica Factura (requiere emisión).
function esVentaConGuia(entrega) {
  return /^venta con gu[ií]a$/i.test((entrega?.substatus || "").trim());
}
function esVentaConFactura(entrega, pedido) {
  if (!entrega || !entregaGestionada(entrega)) return false;
  // "Venta con Guía": entrega con guía de despacho electrónica; siempre va a factura.
  if (esVentaConGuia(entrega)) return true;
  if ((entrega.substatus || "").trim() !== "Venta") return false;
  // Cierres con el formulario antiguo traen "Tipo de Documento": manda lo que
  // marcó el chofer (así se trabajó hasta dic-2026). El formulario nuevo ya no lo
  // pregunta: ahí manda el tipo de documento del pedido en la app.
  // Si la factura se pidió junto con el pedido, antes del despacho (emisión
  // anticipada), manda el pedido aunque el chofer haya marcado otra cosa.
  if (pedido?.documento_inmediato && pedido?.tipo_documento === "factura") return true;
  const tdocDT = tipoDocumentoEntregaDT(entrega);
  if (tdocDT) return /factura/i.test(tdocDT);
  return pedido?.tipo_documento === "factura";
}
// Campo "N° Boleta/Factura/Voucher" — número referencial que el chofer puede dejar en terreno
// (no es necesariamente el folio tributario final, por eso la app permite registrar el propio).
function numeroDocRefDT(entrega) {
  const a = answersFromRaw(entrega).find((x) => /n.?\s*boleta.*factura.*voucher/i.test(x.name));
  return a && a.val ? String(a.val).trim() : "";
}
// Fecha de hoy en Chile como "YYYY-MM-DD" (para inputs type=date).
function hoyCL() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
}
// Fecha (YYYY-MM-DD) → mediodía en Chile, para calcular días sin desfases de zona horaria.
function fechaCLaMs(f) {
  return f ? new Date(String(f).slice(0, 10) + "T12:00:00-03:00").getTime() : null;
}
function fechaCLTexto(f) {
  if (!f) return "";
  const [y, m, d] = String(f).slice(0, 10).split("-");
  return `${d}-${m}-${y}`;
}
// Fecha real en que el cliente pagó. Desde nov-2026 se registra aparte
// (cobro_fecha_pago); antes solo existía la fecha en que se registró en la app.
function fechaPagoRealMs(p) {
  if (!p) return null;
  if (p.cobro_fecha_pago) return fechaCLaMs(p.cobro_fecha_pago);
  return p.cobro_at ? new Date(p.cobro_at).getTime() : null;
}

// Medios de pago de clientes (registro de movimientos de cobro, base ERP).
const MEDIOS_PAGO = [
  { v: "transferencia", l: "Transferencia", tipoCuenta: "banco" },
  { v: "efectivo", l: "Efectivo", tipoCuenta: "caja" },
  { v: "sumup", l: "SumUp (link o tienda)", tipoCuenta: "sumup" },
  { v: "tarjeta", l: "Tarjeta (POS SumUp)", tipoCuenta: "sumup" },
  { v: "otro", l: "Otro", tipoCuenta: null },
];
const medioPagoLabel = (v) => MEDIOS_PAGO.find((m) => m.v === v)?.l || (v || "—");

// Bidones vacíos pendientes de retiro, según el campo numeral "Bidón Pendiente de Entrega".
function bidonesPendientesDT(entrega) {
  if (!entrega || !entregaGestionada(entrega)) return 0;
  const n = Number(entrega.bidon_pendiente);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// ── Paginación: Supabase (PostgREST) devuelve como MÁXIMO 1000 filas por consulta ──
// aunque se pida .limit(3000) o no se ponga límite. Al superar 1000 pedidos, los más
// nuevos quedaban fuera de los cálculos (ej.: AQ-00962 no descontaba del efectivo).
// `build` debe ser una función que arme la consulta desde cero, con un .order()
// sobre una columna única (id / dispatch_id) para que las páginas no se crucen.
async function traerTodo(build, pagina = 1000) {
  let todo = [];
  for (let desde = 0; ; desde += pagina) {
    const { data, error } = await build().range(desde, desde + pagina - 1);
    if (error) return { data: todo, error };
    todo = todo.concat(data || []);
    if (!data || data.length < pagina) break;
  }
  return { data: todo, error: null };
}

// ── Reglas de caja compartidas (panel gerencial + mantenedor de deudas) ──
const normGuia = (g) => String(g || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
// Fechas de DispatchTrack vienen como "2026-11-18 12:40:32-0300" o ISO; se normalizan para todos los navegadores.
function parseFechaDT(s) {
  if (!s) return null;
  // Normaliza la zona horaria al final de la hora: -0300 → -03:00, +00 → +00:00.
  const t = String(s).trim().replace(" ", "T")
    .replace(/(T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)([+-]\d{2})(\d{2})?$/, (_, h, hh, mm) => `${h}${hh}:${mm || "00"}`);
  const d = new Date(t);
  return isNaN(d.getTime()) ? null : d;
}
const mesSantiago = (d) => d.toLocaleDateString("en-CA", { timeZone: "America/Santiago" }).slice(0, 7); // YYYY-MM
const fechaSantiago = (d) => d.toLocaleDateString("es-CL", { timeZone: "America/Santiago", day: "2-digit", month: "2-digit", year: "numeric" });
const etiquetaMes = (mesKey) => {
  const [y, m] = mesKey.split("-").map(Number);
  const s = new Date(y, m - 1, 1).toLocaleDateString("es-CL", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const moverMes = (mesKey, delta) => {
  const [y, m] = mesKey.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
// Guías excluidas de todo cálculo de caja.
const EXCLUIR_GUIAS = new Set(["AQ00015", "AQ00012", "AQ00006"]);
// Chofer real cuando DispatchTrack dejó el campo vacío. Clave = guía sin guiones.
const CHOFER_OVERRIDE = { "AQ00043": "Felipe Hernandez" };
// Responsable del efectivo (decisión dic-2026): todo el efectivo a rendir se le asigna a Italo,
// incluidos los saldos históricos de Felipe (se fue en junio), los movimientos sin chofer y los
// de la ruta de César. En el detalle se conserva el chofer original de DispatchTrack.
const RESPONSABLE_EFECTIVO = "Italo Loiza";
// Desde el 14-dic-2026 (último ajuste de caja) el efectivo se lleva por persona: lo de la ruta
// de César queda en su propia caja y todo lo demás sigue en la de Italo. Lo anterior a esa
// fecha queda como estaba (cuadrado con lo que declararon Italo y Jorge).
const CORTE_CAJA_POR_PERSONA = "2026-12-14";
const CAJA_CESAR = "César Ortiz";
// Regla (17-dic-2026): en DispatchTrack vale quien gestionó la entrega con su usuario móvil, no el
// chofer con que se cargó el pedido. El webhook no trae el usuario móvil, así que se usa el vehículo
// de la ruta: las rutas del usuario de César (AQ1) van en su furgón.
const PATENTE_PERSONA = { SCPC29: "Cesar Ortiz" };
function choferRealDT(e) {
  const pat = String(e?.truck_identifier || e?.raw?.truck_identifier || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return PATENTE_PERSONA[pat] || (e?.chofer || "").trim();
}
// Efectivo recibido por alguien distinto a lo que dice el cierre de DispatchTrack.
// Clave = guía sin guiones. Reemplaza la recaudación de esa guía (monto, responsable y fecha).
const EFECTIVO_MANUAL = {
  // Cecilia Gómez (Estación Central): el marido le pagó $5.000 en efectivo a César; en DT quedó
  // como transferencia. El excedente quedó como abono a favor de la clienta.
  "AQ01707": { monto: 5000, resp: CAJA_CESAR, fecha: "2026-12-15", chofer: "César Ortiz" },
  // Isabel: pagado completo con $2.500 en efectivo a César (en DT quedó como transferencia $2.500).
  "AQ01633": { monto: 2500, resp: CAJA_CESAR, fecha: "2026-12-07", chofer: "César Ortiz" },
  // Paola Silva Rivas: la entregó César, pero quedó en la ruta HWDC28 de Italo (cambio logístico del día).
  // César recibió los $10.000 en efectivo; Italo no recaudó nada de este pedido.
  "AQ01739": { monto: 10000, resp: CAJA_CESAR, fecha: "2026-12-17", chofer: "César Ortiz" },
};
const RESPONSABLES_CAJA = [RESPONSABLE_EFECTIVO, CAJA_CESAR];
function responsableCaja(nombre, fecha) {
  const n = String(nombre || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (fecha && fecha >= CORTE_CAJA_POR_PERSONA && /cesar/.test(n)) return CAJA_CESAR;
  return RESPONSABLE_EFECTIVO;
}
// Compras Proveedor mal marcadas "Pagado" en DispatchTrack y que están PENDIENTES.
const FORZAR_PENDIENTE = new Set(["AQ00013", "AQ00193", "AQ00249"]);

// Lee del formulario de "Compra Proveedor" (DispatchTrack) las unidades por
// formato. Tolerante a la grafía del nombre del campo: busca 20/12/10 + "lt".
function numFrom(v) {
  const n = Number(String(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
function unidadesCompraProveedor(entrega) {
  let u20 = 0, u12 = 0, u10 = 0;
  answersFromRaw(entrega).forEach((a) => {
    const nm = (a.name || "").toLowerCase();
    if (/bid[oó]n/.test(nm)) return; // bidones nuevos no son recargas
    if (/20\s*l/.test(nm)) u20 += numFrom(a.val);
    else if (/12\s*l/.test(nm)) u12 += numFrom(a.val);
    else if (/10\s*l/.test(nm)) u10 += numFrom(a.val);
  });
  return { u20, u12, u10 };
}

// ── Resumen ejecutivo de caja (Excel, una hoja por chofer) ──────────
// Carga SheetJS desde CDN bajo demanda: NO requiere tocar package.json ni
// instalar nada en Vercel. Arma un libro con: Resumen general · una hoja por
// chofer (con su detalle) · Pendiente de pago a proveedor.
let _sheetJsPromise = null;
function cargarSheetJS() {
  if (typeof window !== "undefined" && window.XLSX) return Promise.resolve(window.XLSX);
  if (_sheetJsPromise) return _sheetJsPromise;
  _sheetJsPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
    s.onload = () => resolve(window.XLSX);
    s.onerror = () => reject(new Error("No se pudo cargar SheetJS"));
    document.head.appendChild(s);
  });
  return _sheetJsPromise;
}
function nombreHojaUnico(s, usados) {
  let base = String(s || "Chofer").replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 28) || "Chofer";
  let n = base, i = 2;
  while (usados.has(n.toLowerCase())) { n = base.slice(0, 26) + " " + i; i++; }
  usados.add(n.toLowerCase());
  return n;
}
async function descargarResumenEjecutivo(ger) {
  const ef = ger?.efectivo;
  if (!ef) return;
  const XLSX = await cargarSheetJS();
  const wb = XLSX.utils.book_new();
  const usados = new Set();
  const hoy = new Date();
  const corteTxt = hoy.toLocaleDateString("es-CL", { day: "2-digit", month: "long", year: "numeric" });

  // 1) Resumen general
  const resumen = [
    ["Resumen ejecutivo de caja", ""],
    ["Corte al", corteTxt],
    ["Generado", hoy.toLocaleString("es-CL")],
    ["", ""],
    ["Concepto", "Monto"],
    ["Recaudación de efectivo", ef.recaudacion],
    ["(−) Compras (Tipo ≠ Rendición Efectivo)", -ef.comprasNoRend],
    ["(−) Compra Proveedor pagada", -ef.compraProvPagado],
    ["(−) Rendición de efectivo entregada", -ef.rendicion],
    ["= Efectivo a Rendir", ef.aRendir],
    ["", ""],
    ["Pendiente de pago a proveedor", ger.provPendiente?.total || 0],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(resumen), nombreHojaUnico("Resumen", usados));

  // 2) Una hoja por chofer
  (ef.choferes || []).forEach((c) => {
    const filas = [
      ["Chofer", c.chofer],
      ["Corte al", corteTxt],
      ["", ""],
      ["Concepto", "Monto"],
      ["Recaudación", c.recaudacion],
      ["Compras (≠ rendición)", -c.comprasNoRend],
      ["Compra proveedor pagada", -c.compraProvPagado],
      ["Rendición entregada", -c.rendicion],
      ["A Rendir", c.aRendir],
      ["", ""],
    ];
    const recCh = (ef.recaudaciones || []).filter((x) => (x.resp || RESPONSABLE_EFECTIVO) === c.chofer);
    if (recCh.length) {
      filas.push(["Detalle recaudación", ""], ["Guía", "Monto"]);
      recCh.forEach((x) => filas.push([x.guide || "", x.monto]));
      filas.push(["", ""]);
    }
    const comprasCh = (ef.compras || []).filter((x) => (x.resp || RESPONSABLE_EFECTIVO) === c.chofer);
    if (comprasCh.length) {
      filas.push(["Detalle compras (≠ rendición)", "", ""], ["Tipo", "Guía", "Monto"]);
      comprasCh.forEach((x) => filas.push([x.tipo, x.guide || "", x.monto]));
      filas.push(["", "", ""]);
    }
    const provCh = (ef.compraProvPagadoDet || []).filter((x) => (x.resp || RESPONSABLE_EFECTIVO) === c.chofer);
    if (provCh.length) {
      filas.push(["Detalle compra proveedor pagada", "", ""], ["Proveedor", "Guía", "Monto"]);
      provCh.forEach((x) => filas.push([x.proveedor, x.guide || "", x.monto]));
      filas.push(["", "", ""]);
    }
    const rendCh = (ef.rendiciones || []).filter((x) => (x.resp || RESPONSABLE_EFECTIVO) === c.chofer);
    if (rendCh.length) {
      filas.push(["Detalle rendiciones de efectivo", ""], ["Guía", "Monto"]);
      rendCh.forEach((x) => filas.push([x.guide || "", x.monto]));
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), nombreHojaUnico(c.chofer, usados));
  });

  // 3) Pendiente de pago a proveedor
  const pend = [
    ["Pendiente de pago a proveedor", "", "", ""],
    ["Corte al", corteTxt, "", ""],
    ["", "", "", ""],
    ["Proveedor", "Guía", "Chofer", "Monto"],
  ];
  (ger.provPendiente?.proveedores || []).forEach((p) => {
    (p.facturas || []).forEach((f) => pend.push([p.proveedor, f.guide || "", f.chofer || "", f.monto]));
  });
  pend.push(["", "", "Total", ger.provPendiente?.total || 0]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(pend), nombreHojaUnico("Pendiente proveedor", usados));

  XLSX.writeFile(wb, `Resumen_ejecutivo_caja_${hoy.toISOString().slice(0, 10)}.xlsx`);
}

// ── Caja del mes (Efectivo a Rendir + Pendiente proveedor) para un mesKey ──
// Reutilizable por el panel gerencial y por el dashboard admin/operador.
//
// IMPORTANTE: "Efectivo a Rendir" y "Pendiente pago proveedor" son SALDOS (estado actual),
// no flujos del mes — por eso se calculan de forma ACUMULATIVA (todas las guías hasta el
// fin del mes consultado), para que lo pendiente de un mes que se resuelve (rendición o
// pago de factura) en un mes posterior se refleje correctamente y no quede "perdido".
// "Costo recargas del mes" en cambio SÍ es un flujo y se mantiene acotado al mes exacto.
// ── Compras registradas en la app (menú Compras, desde nov-2026; no pasan por DT) ──
// Devuelve las compras vigentes (no anuladas) creadas antes de limiteSup (YYYY-MM-DD, exclusivo)
// con sus ítems. Si la tabla aún no existe, devuelve [].
async function cargarComprasApp(limiteSup) {
  try {
    const { data: cs, error } = await traerTodo(() => {
      let q = supabase.from("compras").select("*").eq("anulada", false);
      if (limiteSup) q = q.lt("fecha", limiteSup);
      return q.order("id", { ascending: true });
    });
    if (error) return [];
    const ids = (cs || []).map((c) => c.id);
    const its = {};
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await supabase.from("compra_items").select("*").in("compra_id", ids.slice(i, i + 200));
      (data || []).forEach((it) => { (its[it.compra_id] = its[it.compra_id] || []).push(it); });
    }
    return (cs || []).map((c) => ({ ...c, items: its[c.id] || [] }));
  } catch { return []; }
}
function detalleCompraApp(c) {
  return (c.items || []).map((it) => `${Number(it.cantidad).toLocaleString("es-CL")} ${it.descripcion}`).join(" · ") || "sin ítems";
}

async function calcularCajaMes(mesKey) {
  await cargarPreciosProveedor();
  const efectivo = {
    recaudacion: 0, comprasNoRend: 0, compraProvPagado: 0, rendicion: 0, aRendir: 0,
    compras: [], rendiciones: [], compraProvPagadoDet: [], recaudaciones: [], choferes: [],
  };
  let provPendiente = { total: 0, count: 0, proveedores: [] };
  let provResumen = { generado: 0, pagado: 0, pendiente: 0 };
  let costo = { total: 0, u20: 0, u12: 0, u10: 0, porDia: [] };
  try {
    // Límite superior EXCLUSIVO = primer día del mes siguiente a mesKey.
    const [ay, am] = mesKey.split("-").map(Number);
    const limiteSup = new Date(ay, am, 1).toISOString().slice(0, 10);

    // Todas las guías creadas hasta el fin de mesKey (acumulado, sin límite inferior).
    const { data: peds } = await traerTodo(() => supabase
      .from("pedidos").select("created_at, numero_guia").lt("created_at", limiteSup)
      .order("id", { ascending: true }));
    const guiasDelMesSet = new Set(); // sólo para "costo recargas": flujo exacto del mes.
    const guiasHasta = [];
    const vistos = new Set();
    const mesDeGuia = {}; // guía → mes (YYYY-MM) en que se creó el pedido, para la caja mensual
    (peds || []).forEach((p) => {
      if (!p.numero_guia) return;
      if (!mesDeGuia[p.numero_guia]) mesDeGuia[p.numero_guia] = (p.created_at || "").slice(0, 7);
      if ((p.created_at || "").slice(0, 7) === mesKey) guiasDelMesSet.add(p.numero_guia);
      if (!vistos.has(p.numero_guia)) { vistos.add(p.numero_guia); guiasHasta.push(p.numero_guia); }
    });
    let entsMes = [];
    {
      const lotes = [];
      for (let i = 0; i < guiasHasta.length; i += 200) lotes.push(guiasHasta.slice(i, i + 200));
      const resultados = await Promise.all(
        lotes.map((lote) => supabase.from("dt_entregas").select("*").in("guide", lote))
      );
      resultados.forEach(({ data }) => { entsMes = entsMes.concat(data || []); });
    }
    const porGuia = {};
    entsMes.forEach((e) => {
      if (!e.guide) return;
      const t = e.gestionado_en ? new Date(e.gestionado_en).getTime() : 0;
      const prev = porGuia[e.guide];
      const tp = prev?.gestionado_en ? new Date(prev.gestionado_en).getTime() : -1;
      if (!prev || t >= tp) porGuia[e.guide] = e;
    });
    // Pagos a proveedor: acumulado (sin filtrar por mes) — un pago hecho en cualquier
    // momento debe reflejarse siempre, sin importar en qué mes se generó la factura.
    // Traemos TODOS los registros (no solo pagado=true) para poder restar los
    // abonos parciales del saldo pendiente — si no, el dashboard mostraba el
    // monto completo de la factura aunque ya tuviera un abono registrado.
    const pagadosSet = new Set();
    const abonadoMap = {};
    try {
      const { data: pgs } = await supabase
        .from("pagos_proveedor").select("numero_guia, pagado, abonado");
      (pgs || []).forEach((p) => {
        if (p.pagado) pagadosSet.add(normGuia(p.numero_guia));
        if (Number(p.abonado) > 0) abonadoMap[normGuia(p.numero_guia)] = Number(p.abonado);
      });
    } catch { /* tabla aún no creada */ }
    let generadoProv = 0, pagadoProvTotal = 0;
    const diasCosto = {};
    const chofMap = {};
    const slotChofer = (nombreDT, mes, fecha, forzar) => {
      // forzar: ajustes manuales (EFECTIVO_MANUAL) van a la persona indicada aunque sean anteriores al corte.
      const nombre = forzar ? nombreDT : responsableCaja(nombreDT, fecha);
      if (!chofMap[nombre]) chofMap[nombre] = { chofer: nombre, recaudacion: 0, comprasNoRend: 0, compraProvPagado: 0, rendicion: 0, aRendir: 0 };
      // Movimientos por mes (el saldo se arrastra al mes siguiente en la vista mensual).
      const m = mes || "sin-fecha";
      const nuevoMes = () => ({ mes: m, recaudacion: 0, comprasNoRend: 0, compraProvPagado: 0, rendicion: 0 });
      if (!porMes[m]) porMes[m] = nuevoMes();
      if (!porMesPersona[nombre]) porMesPersona[nombre] = {};
      if (!porMesPersona[nombre][m]) porMesPersona[nombre][m] = nuevoMes();
      const cm = chofMap[nombre], pm = porMes[m], pp = porMesPersona[nombre][m];
      // Devuelve un "slot" que suma a la vez al responsable, al mes y al mes del responsable.
      const slot = new Proxy(cm, { get: (t, k) => t[k], set: (t, k, v) => { const d = v - t[k]; t[k] = v; if (k in pm) { pm[k] += d; pp[k] += d; } return true; } });
      return { sc: slot, resp: nombre, mes: m };
    };
    const porMes = {};
    const porMesPersona = {};
    Object.values(porGuia).forEach((e) => {
      const gN = normGuia(e.guide);
      if (EXCLUIR_GUIAS.has(gN)) return;
      const chofer = CHOFER_OVERRIDE[gN] || choferRealDT(e) || "Sin chofer";
      // Mes y fecha reales del movimiento (cuando se cerró en DispatchTrack); si falta, el del pedido.
      const fechaMov = String(e.gestionado_en || "").slice(0, 10);
      const { sc, resp, mes } = slotChofer(chofer, fechaMov.slice(0, 7) || mesDeGuia[e.guide], fechaMov);
      const mv = { chofer, resp, mes, fecha: fechaMov };
      const man = EFECTIVO_MANUAL[gN];
      if (man) {
        const r = slotChofer(man.resp, man.fecha.slice(0, 7), man.fecha, true);
        r.sc.recaudacion += man.monto;
        efectivo.recaudacion += man.monto;
        efectivo.recaudaciones.push({ guide: e.guide, monto: man.monto, chofer: man.chofer, resp: r.resp, mes: r.mes, fecha: man.fecha });
        const dif = man.resto && esEfectivoRecaudado(e) ? montoEfectivoRecaudado(e) - man.monto : 0;
        if (dif > 0) {
          sc.recaudacion += dif; efectivo.recaudacion += dif;
          efectivo.recaudaciones.push({ guide: e.guide, monto: dif, ...mv });
        }
      } else if (esEfectivoRecaudado(e)) {
        const m = montoEfectivoRecaudado(e);
        efectivo.recaudacion += m; sc.recaudacion += m;
        efectivo.recaudaciones.push({ guide: e.guide, monto: m, ...mv });
      }
      if (esCompraNoRendicion(e)) {
        const m = montoCompra(e);
        efectivo.comprasNoRend += m; sc.comprasNoRend += m;
        efectivo.compras.push({ guide: e.guide, monto: m, tipo: tipoCompra(e) || "Compra", ...mv });
      }
      if (esRendicionEfectivo(e)) {
        const m = montoRendicion(e);
        efectivo.rendicion += m; sc.rendicion += m;
        efectivo.rendiciones.push({ guide: e.guide, monto: m, ...mv });
      }
      const esProv = esCompraProveedor(e);
      if (esProv) {
        // Costo real por unidades del formulario (20L $600 · 12/10L $300).
        // Flujo del mes exacto: sólo cuenta si la guía se creó dentro de mesKey.
        if (guiasDelMesSet.has(e.guide)) {
          const un = unidadesCompraProveedor(e);
          if (un.u20 || un.u12 || un.u10) {
            const c = un.u20 * 600 + (un.u12 + un.u10) * 300;
            costo.total += c; costo.u20 += un.u20; costo.u12 += un.u12; costo.u10 += un.u10;
            const dia = (e.gestionado_en || "").slice(0, 10) || mesKey;
            if (!diasCosto[dia]) diasCosto[dia] = { dia, total: 0, u20: 0, u12: 0, u10: 0, items: [] };
            const d = diasCosto[dia];
            d.total += c; d.u20 += un.u20; d.u12 += un.u12; d.u10 += un.u10;
            d.items.push({ guide: e.guide, proveedor: nombreProveedor(e), u20: un.u20, u12: un.u12, u10: un.u10, costo: c });
          }
        }
        const m = montoCompraProveedor(e);
        generadoProv += m;
        const abonado = abonadoMap[gN] || 0;
        const saldo = Math.max(0, m - abonado);
        const pagadoApp = pagadosSet.has(gN);
        const pagadoDT = !FORZAR_PENDIENTE.has(gN) && esCompraProvPagada(e);
        const pagada = pagadoApp || pagadoDT;
        if (pagada) pagadoProvTotal += m;
        else pagadoProvTotal += abonado; // abono parcial también cuenta como "pagado/abonado" acumulado
        if (pagadoDT) {
          efectivo.compraProvPagado += m; sc.compraProvPagado += m;
          efectivo.compraProvPagadoDet.push({ guide: e.guide, monto: m, proveedor: nombreProveedor(e), ...mv });
        }
        if (!pagada && saldo > 0) {
          provPendiente.total += saldo;
          provPendiente.count += 1;
          const nom = nombreProveedor(e);
          const slot = provPendiente.proveedores.find((x) => x.proveedor === nom);
          if (slot) {
            slot.monto += saldo; slot.count += 1; slot.guias.push(e.guide);
            if (!slot.choferes.includes(chofer)) slot.choferes.push(chofer);
            slot.facturas.push({ guide: e.guide, monto: saldo, chofer });
          } else {
            provPendiente.proveedores.push({
              proveedor: nom, monto: saldo, count: 1, guias: [e.guide],
              choferes: [chofer], facturas: [{ guide: e.guide, monto: saldo, chofer }],
            });
          }
        }
      }
    });
    // Compras del menú Compras (app). Pagadas en efectivo → descuentan de la caja de quien compró
    // (general → "compras", proveedor → "compra proveedor pagada"). Pendientes → pendiente proveedor.
    const comprasApp = await cargarComprasApp(limiteSup);
    comprasApp.forEach((c) => {
      const chofer = (c.comprador || "").trim() || "Sin chofer";
      const m = Number(c.total) || 0;
      const gN = normGuia(c.numero);
      const pagadaApp = pagadosSet.has(gN);
      const pagada = c.estado_pago === "pagado" || pagadaApp;
      const abonado = abonadoMap[gN] || 0;
      generadoProv += m;
      if (pagada) pagadoProvTotal += m; else pagadoProvTotal += abonado;
      if (c.estado_pago === "pagado" && c.medio_pago === "efectivo_ruta") {
        const fechaMov = String(c.fecha || "").slice(0, 10);
        const { sc, resp, mes } = slotChofer(chofer, fechaMov.slice(0, 7), fechaMov);
        const mv = { chofer, resp, mes, fecha: fechaMov };
        if (c.clasificacion === "general") {
          efectivo.comprasNoRend += m; sc.comprasNoRend += m;
          efectivo.compras.push({ guide: c.numero, monto: m, tipo: "Compra general · " + c.proveedor_nombre, ...mv });
        } else {
          efectivo.compraProvPagado += m; sc.compraProvPagado += m;
          efectivo.compraProvPagadoDet.push({ guide: c.numero, monto: m, proveedor: c.proveedor_nombre, ...mv });
        }
      }
      const saldo = Math.max(0, m - abonado);
      if (!pagada && saldo > 0) {
        provPendiente.total += saldo; provPendiente.count += 1;
        const nom = c.proveedor_nombre;
        const slot = provPendiente.proveedores.find((x) => x.proveedor === nom);
        if (slot) {
          slot.monto += saldo; slot.count += 1; slot.guias.push(c.numero);
          if (!slot.choferes.includes(chofer)) slot.choferes.push(chofer);
          slot.facturas.push({ guide: c.numero, monto: saldo, chofer });
        } else {
          provPendiente.proveedores.push({ proveedor: nom, monto: saldo, count: 1, guias: [c.numero], choferes: [chofer], facturas: [{ guide: c.numero, monto: saldo, chofer }] });
        }
      }
      // Costo recargas del mes (flujo): recargas de agua compradas en el mes.
      if (String(c.fecha).slice(0, 7) === mesKey) {
        let u20 = 0, u12 = 0, cst = 0;
        (c.items || []).forEach((it) => {
          if (it.codigo === "recarga_20") { u20 += Number(it.cantidad) || 0; cst += Number(it.subtotal) || 0; }
          else if (it.codigo === "recarga_1012") { u12 += Number(it.cantidad) || 0; cst += Number(it.subtotal) || 0; }
        });
        if (u20 || u12) {
          costo.total += cst; costo.u20 += u20; costo.u12 += u12;
          const dia = String(c.fecha);
          if (!diasCosto[dia]) diasCosto[dia] = { dia, total: 0, u20: 0, u12: 0, u10: 0, items: [] };
          const d = diasCosto[dia];
          d.total += cst; d.u20 += u20; d.u12 += u12;
          d.items.push({ guide: c.numero, proveedor: c.proveedor_nombre, u20, u12, u10: 0, costo: cst });
        }
      }
    });

    efectivo.aRendir = efectivo.recaudacion - efectivo.comprasNoRend - efectivo.compraProvPagado - efectivo.rendicion;
    // Siempre aparecen Italo y César, aunque uno no tenga movimientos.
    RESPONSABLES_CAJA.forEach((n) => { if (!chofMap[n]) chofMap[n] = { chofer: n, recaudacion: 0, comprasNoRend: 0, compraProvPagado: 0, rendicion: 0, aRendir: 0 }; });
    efectivo.mesKey = mesKey;
    efectivo.choferes = Object.values(chofMap).map((c) => ({
      ...c, aRendir: c.recaudacion - c.comprasNoRend - c.compraProvPagado - c.rendicion,
    })).sort((a, b) => b.aRendir - a.aRendir);
    // Caja mensual con saldo arrastrado: saldo inicial (del mes anterior) + recaudado − gastos − rendido.
    const arrastrar = (mapa) => {
      let saldo = 0;
      return Object.values(mapa || {}).filter((m) => m.mes !== "sin-fecha").sort((a, b) => a.mes.localeCompare(b.mes)).map((m) => {
        const inicial = saldo;
        const neto = m.recaudacion - m.comprasNoRend - m.compraProvPagado - m.rendicion;
        saldo = inicial + neto;
        return { ...m, inicial, neto, final: saldo };
      });
    };
    efectivo.porMesPersona = {};
    RESPONSABLES_CAJA.forEach((n) => { efectivo.porMesPersona[n] = arrastrar(porMesPersona[n]); });
    {
      let saldo = 0;
      efectivo.porMes = Object.values(porMes).filter((m) => m.mes !== "sin-fecha").sort((a, b) => a.mes.localeCompare(b.mes)).map((m) => {
        const inicial = saldo;
        const neto = m.recaudacion - m.comprasNoRend - m.compraProvPagado - m.rendicion;
        saldo = inicial + neto;
        return { ...m, inicial, neto, final: saldo };
      });
      const sf = porMes["sin-fecha"];
      if (sf) efectivo.sinFecha = sf.recaudacion - sf.comprasNoRend - sf.compraProvPagado - sf.rendicion;
    }
    provPendiente.proveedores.sort((a, b) => b.monto - a.monto);
    provResumen = { generado: generadoProv, pagado: pagadoProvTotal, pendiente: provPendiente.total };
    costo.porDia = Object.values(diasCosto).sort((a, b) => a.dia.localeCompare(b.dia));
  } catch { /* si falla, caja en cero */ }
  return { efectivo, provPendiente, provResumen, costo };
}

// Aviso de versión nueva: si la pestaña quedó abierta desde antes de un
// despliegue, sigue corriendo el código viejo (pasó con la fecha real de pago).
function useVersionNueva() {
  const [hay, setHay] = useState(false);
  useEffect(() => {
    if (import.meta.env.DEV) return;
    const actual = typeof __BUILD_ID__ !== "undefined" ? __BUILD_ID__ : "";
    async function revisar() {
      try {
        const r = await fetch("/version.json?t=" + Date.now(), { cache: "no-store" });
        if (!r.ok) return;
        const { build } = await r.json();
        if (build && actual && build !== actual) setHay(true);
      } catch { /* sin red: se reintenta */ }
    }
    revisar();
    const t = setInterval(revisar, 120000);
    const alVolver = () => { if (document.visibilityState === "visible") revisar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", alVolver); };
  }, []);
  return hay;
}

export default function App() {
  const versionNueva = useVersionNueva();
  const credsListas =
    SUPABASE_URL && !SUPABASE_URL.startsWith("PEGA_");

  // Catálogos
  const [clientes, setClientes] = useState([]);
  const [productos, setProductos] = useState([]);
  const [tramos, setTramos] = useState([]);
  const [todosDomicilios, setTodosDomicilios] = useState([]); // índice para buscar por identificador_dt (215-1)
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");

  // Selección de cliente / domicilio / plan
  const [buscarCliente, setBuscarCliente] = useState("");
  const [cliente, setCliente] = useState(null);
  const [domicilios, setDomicilios] = useState([]);
  const [domicilioId, setDomicilioId] = useState("");
  const [planPrepago, setPlanPrepago] = useState(null);
  // Pedidos ya imputados al plan (para el cupo mensual: máx. recargas y pedidos por mes)
  const [planPedidos, setPlanPedidos] = useState([]);
  const [descCliente, setDescCliente] = useState([]);
  const [consumePlan, setConsumePlan] = useState(false);

  // Líneas y descuentos
  const [items, setItems] = useState([]);
  const [descuentos, setDescuentos] = useState([]);

  // Cabecera
  const [tipoDocumento, setTipoDocumento] = useState("boleta");
  const [documentoInmediato, setDocumentoInmediato] = useState(false); // cliente pide boleta/factura al hacer el pedido
  const [tipoPago, setTipoPago] = useState("Por Cobrar");
  const [rutFactura, setRutFactura] = useState("");
  const [marca, setMarca] = useState("TrisQ");
  // Fecha de entrega: mañana 09:00 → 17:00 por defecto
  function fechaManana(hora) {
    const d = new Date(); d.setDate(d.getDate() + 1);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${hora}`;
  }
  const [fechaMin, setFechaMin] = useState(() => fechaManana("09:00"));
  const [fechaMax, setFechaMax] = useState(() => fechaManana("17:00"));
  // Piloto de calendario de reparto (dic-2026): fecha sugerida según la comuna del domicilio.
  const [fechaSug, setFechaSug] = useState(null);
  const [fechaManual, setFechaManual] = useState(false);
  const [planProg, setPlanProg] = useState(null);
  // Fecha de entrega: hoy (usada por el perfil distribuidor)
  function fechaHoy(hora) {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${hora}`;
  }
  const [observacion, setObservacion] = useState("");
  // Detalle de compra a proveedor (cuando el pedido lleva la línea CP1 · Compra).
  const [compraDet, setCompraDet] = useState(COMPRA_VACIA);
  const [esFine, setEsFine] = useState(false); // pedido despachado por cuenta de Fine ($800/ítem)
  const [esFineMini, setEsFineMini] = useState(false); // pedido Fine Mini Market ($400/ítem)
  const [creadoPor, setCreadoPor] = useState("");
  const [nroDte, setNroDte] = useState("");

  // Nº de pedido reservado al iniciar la toma (correlativo atómico desde la base).
  const [numeroReservado, setNumeroReservado] = useState(null);
  const [reservandoNum, setReservandoNum] = useState(false);
  const [errorReserva, setErrorReserva] = useState("");

  // Guardado
  const [guardando, setGuardando] = useState(false);
  const [resultado, setResultado] = useState(null); // { ok, guia, sync, msg }

  // Navegación entre vistas: inicio (dashboard) | nuevo | mantenedor | confirmacion
  const VISTAS_PERSISTIBLES = ["inicio", "nuevo", "mantenedor", "cobranzas", "deudasprov", "cotizaciones", "facturas", "boletas", "bidones", "sumup", "carga", "compras", "hub", "planes", "habitos"];
  const [vista, setVista] = useState(() => {
    try {
      const guardada = sessionStorage.getItem("aq_vista");
      return VISTAS_PERSISTIBLES.includes(guardada) ? guardada : "inicio";
    } catch { return "inicio"; }
  });
  const [confirma, setConfirma] = useState(null); // { guia, mensaje, emailEnviado, emailDestino, sync }

  // ── Autenticación (Supabase Auth) ──────────────────────────
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState(null);
  const [rol, setRol] = useState(null);           // admin | operador | gerencial | distribuidor
  const [perfilNombre, setPerfilNombre] = useState("");
  // Datos duros del distribuidor (de su fila en `perfiles`): nombre de chofer e
  // identificador_dt de su propio domicilio (ej. "215-1"). Quedan fijos al login.
  const [distChofer, setDistChofer] = useState("");
  const [distIdentDt, setDistIdentDt] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginError, setLoginError] = useState("");
  const [logueando, setLogueando] = useState(false);

  // ── Dashboard gerencial (solo lectura, con gráficos) ───────
  const [ger, setGer] = useState(null);
  const [cargandoGer, setCargandoGer] = useState(false);
  const [errorGer, setErrorGer] = useState("");
  const [popEfectivo, setPopEfectivo] = useState(false);   // pop-up "Efectivo a Rendir"
  const [popProveedor, setPopProveedor] = useState(false); // pop-up "Pendiente pago proveedor"
  const [mixVista, setMixVista] = useState("torta");       // "torta" | "barras"

  // ── Mantenedor de deudas a proveedor (admin/operador) ──────
  const [deudasProv, setDeudasProv] = useState(null);       // [{guide, proveedor, monto, chofer, pagado, ...}]
  const [cargandoDeudas, setCargandoDeudas] = useState(false);
  const [errorDeudas, setErrorDeudas] = useState("");
  const [pagoModal, setPagoModal] = useState(null);         // factura en proceso de pago
  const [pagoFoto, setPagoFoto] = useState(null);           // File del respaldo bancario
  const [subiendoPago, setSubiendoPago] = useState(false);
  const [errorPago, setErrorPago] = useState("");
  // ── Cuenta corriente Fine (despachos por cuenta de Fine: $800 por ítem; Mini Market $400) ──
  const [accesoFine, setAccesoFine] = useState(false);       // permiso puntual (ej. Jorge Martínez)
  // Ven la cuenta Fine: admin y gerencial siempre; otros perfiles solo con acceso_fine.
  const puedeFine = rol === "admin" || rol === "gerencial" || (!!rol && accesoFine);
  const [fineDesp, setFineDesp] = useState(null);            // filas de la vista fine_despachos
  const [fineMov, setFineMov] = useState([]);                // pagos y usos como crédito
  const [cargandoFine, setCargandoFine] = useState(false);
  const [errorFine, setErrorFine] = useState("");
  const [okFine, setOkFine] = useState("");
  const [fineModal, setFineModal] = useState(null);          // { tipo: "pago" } | { tipo: "credito", compra }
  const [fineMonto, setFineMonto] = useState("");
  const [fineNota, setFineNota] = useState("");
  const [guardandoFine, setGuardandoFine] = useState(false);
  const [descargandoFine, setDescargandoFine] = useState(false);
  // Lo que Fine debe hoy (también se usa en el botón "Crédito Fine" de Pagos a proveedor).
  const saldoFineGlobal = Math.max(0,
    (fineDesp || []).reduce((s, d) => s + (Number(d.valor) || 0), 0)
    - (fineMov || []).reduce((s, m) => s + (Number(m.monto) || 0), 0));
  const [mesProv, setMesProv] = useState(() => mesSantiago(new Date())); // mes visible en Pagos a proveedor
  const [preciosProv, setPreciosProv] = useState([]);          // filas de precios_proveedor (editor)
  const [verPreciosProv, setVerPreciosProv] = useState(false);
  const [editPrecio, setEditPrecio] = useState({});            // proveedor -> { campo: valor, vigente_desde }
  const [guardandoPrecio, setGuardandoPrecio] = useState("");
  const [msgPrecio, setMsgPrecio] = useState("");
  const [nuevoProvPrecio, setNuevoProvPrecio] = useState("");
  const [verAcumProv, setVerAcumProv] = useState(false);       // acumulado 12 meses (referencial)
  const [seleccionPago, setSeleccionPago] = useState({});   // numero_guia -> bool (marca masiva, solo admin)
  const [guardandoPagoMasivo, setGuardandoPagoMasivo] = useState(false);
  // ── Abonos parciales (cobro a cliente + deuda proveedor) ──
  const [abonoModal, setAbonoModal] = useState(null);       // { tipo:"cobro"|"proveedor", ...datos, saldo }
  const [abonoMonto, setAbonoMonto] = useState("");         // input monto del abono
  const [abonoFecha, setAbonoFecha] = useState("");         // fecha REAL del pago (YYYY-MM-DD)
  const [abonoHist, setAbonoHist] = useState([]);           // historial de abonos del ítem abierto
  const [guardandoAbono, setGuardandoAbono] = useState(false);
  const [errorAbono, setErrorAbono] = useState("");

  // ── Caja y costo del mes para el dashboard admin/operador ──
  const [cajaMes, setCajaMes] = useState(null);     // {efectivo, provPendiente, provResumen, costo}
  const [popCosto, setPopCosto] = useState(false);  // pop-up de detalle de costo
  // Fuente de la caja para los pop-ups: gerencial usa su panel; admin/operador el dashboard.
  // Efectivo en poder de los choferes "hoy" (saldo acumulado a la fecha), para mostrarlo
  // en Compras y Pagos proveedor. Va aparte de cajaMes porque el panel puede estar viendo otro mes.
  const [cajaHoy, setCajaHoy] = useState(null);
  const [cargandoCajaHoy, setCargandoCajaHoy] = useState(false);
  async function cargarCajaHoy() {
    setCargandoCajaHoy(true);
    try { setCajaHoy(await calcularCajaMes(new Date().toISOString().slice(0, 7))); } catch { setCajaHoy(false); }
    finally { setCargandoCajaHoy(false); }
  }
  const enVistaCaja = vista === "compras" || vista === "deudasprov";
  const cajaView = rol === "gerencial" ? ger : (enVistaCaja && cajaHoy ? cajaHoy : cajaMes);

  // Agregar email faltante al cliente desde el formulario
  const [emailNuevo, setEmailNuevo] = useState("");
  const [guardandoEmail, setGuardandoEmail] = useState(false);

  // Dashboard por mes calendario
  const hoyPeriodo = () => new Date().toISOString().slice(0, 7); // YYYY-MM
  const [periodo, setPeriodo] = useState(hoyPeriodo());
  const [pedidosMes, setPedidosMes] = useState([]);
  const [filtroEstado, setFiltroEstado] = useState("todos"); // todos | enviados | pendientes
  const [buscarPedido, setBuscarPedido] = useState("");
  const [cargandoDash, setCargandoDash] = useState(false);
  const [errorDash, setErrorDash] = useState("");

  // Evolución mensual (últimos 6 meses) para el dashboard admin/operador —
  // misma lógica y componente visual que usa el panel gerencial.
  const [evolucion, setEvolucion] = useState(null);
  const [cargandoEvo, setCargandoEvo] = useState(false);
  const [errorEvo, setErrorEvo] = useState("");

  // Mantenedor de bloqueo
  const [buscarMant, setBuscarMant] = useState("");
  const [clienteMant, setClienteMant] = useState(null);
  const [domMant, setDomMant] = useState(null);
  const [bloqMant, setBloqMant] = useState(false);
  const [motivoMant, setMotivoMant] = useState("");
  const [operadorMant, setOperadorMant] = useState("");
  const [guardandoMant, setGuardandoMant] = useState(false);
  const [okMant, setOkMant] = useState("");

  // ── Cotizaciones (admin/operador) ───────────────────────────
  // Para clientes existentes y potenciales (persona/empresa aún no ingresada,
  // solo con RUT de empresa). Al "procesar" una cotización de un potencial se
  // crea recién ahí la ficha en `clientes` (es_empresa=true) y queda enlazada.
  const [cotizaciones, setCotizaciones] = useState([]);
  const [cotizCargado, setCotizCargado] = useState(false);
  const [cargandoCotiz, setCargandoCotiz] = useState(false);
  const [errorCotiz, setErrorCotiz] = useState("");
  const [buscarCotiz, setBuscarCotiz] = useState("");
  const [filtroEstadoCotiz, setFiltroEstadoCotiz] = useState("todas"); // todas | borrador | enviada | aceptada | rechazada | vencida | procesada
  const [cotizEdit, setCotizEdit] = useState(null); // cotización en edición/alta (null = listado)
  const [itemsCotiz, setItemsCotiz] = useState([]);
  const [cotizClienteTipo, setCotizClienteTipo] = useState("existente"); // existente | potencial
  const [buscarCotizCliente, setBuscarCotizCliente] = useState("");
  const [guardandoCotiz, setGuardandoCotiz] = useState(false);
  const [okCotiz, setOkCotiz] = useState("");
  const [procesandoCotiz, setProcesandoCotiz] = useState(false);
  const [generandoPdfCotiz, setGenerandoPdfCotiz] = useState(false);
  const [enviandoCotiz, setEnviandoCotiz] = useState(false);
  // Condición especial del cliente (tabla condiciones_cotizacion, por RUT) que
  // se imprime sola al pie de la cotización. null = el cliente no tiene.
  const [condicionCotiz, setCondicionCotiz] = useState(null);

  // Fichas técnicas de producto (opcionales, se anexan a la cotización por
  // línea). Cache en memoria por clave de producto: "id:<uuid>" para
  // productos reales, "nom:<nombre>" para ítems del catálogo fijo de
  // equipos/planes (sin FK a `productos`).
  const [fichasProducto, setFichasProducto] = useState({}); // clave -> fila de fichas_producto | null (null = ya se buscó y no existe)
  const [fichaEditKey, setFichaEditKey] = useState(null); // key del ítem (it.key) cuya ficha se está editando, o null
  const [fichaEditDraft, setFichaEditDraft] = useState(null); // borrador { producto_id, producto_nombre, descripcion, imagen_url, garantia, specs: [{label,value}] }
  const [guardandoFicha, setGuardandoFicha] = useState(false);
  const [okFicha, setOkFicha] = useState("");
  // Biblioteca de fichas técnicas (listar, crear, editar sin pasar por una cotización).
  const [verFichas, setVerFichas] = useState(false);
  const [listaFichas, setListaFichas] = useState(null);
  const [buscarFicha, setBuscarFicha] = useState("");

  // ── Bloque 4: mantenedores (sub-pestañas) ──────────────────
  const [mantTab, setMantTab] = useState("clientes"); // clientes | productos | perfiles

  // Mantenedor de clientes (alta / edición)
  const [cliEdit, setCliEdit] = useState(null);   // objeto cliente en edición (null = ninguno)
  const [guardandoCli, setGuardandoCli] = useState(false);
  const [okCli, setOkCli] = useState("");
  const [semaforoCli, setSemaforoCli] = useState(null);
  const [domEdit, setDomEdit] = useState(null);    // domicilio en edición { id?, cliente_id, identificador_dt, etiqueta, direccion, comuna, es_principal, _nuevo }
  const [guardandoDom, setGuardandoDom] = useState(false);
  const [okDom, setOkDom] = useState("");
  const [errDom, setErrDom] = useState(""); // { cls, dias, label } o null
  // Historial de pedidos del cliente
  const [histPedidos, setHistPedidos] = useState(null); // null = no cargado
  const [cargandoHist, setCargandoHist] = useState(false);
  const [errorHist, setErrorHist] = useState("");
  const [histItems, setHistItems] = useState({});       // pedido_id -> items[]
  const [histAbierto, setHistAbierto] = useState(null);  // pedido_id expandido
  const [histEntregas, setHistEntregas] = useState({});  // numero_guia -> fila dt_entregas (retorno DispatchTrack)

  // ── Facturas por emitir (Venta + Tipo de Documento = Factura) ──
  const [facturasPend, setFacturasPend] = useState(null);
  const [docsInm, setDocsInm] = useState(null);           // pedidos con documento inmediato (boleta o factura)
  const [cargandoBol, setCargandoBol] = useState(false);
  const [buscarBol, setBuscarBol] = useState("");
  const [cargandoFact, setCargandoFact] = useState(false);
  const [errorFact, setErrorFact] = useState("");
  const [buscarFact, setBuscarFact] = useState("");            // texto de búsqueda por cliente, RUT o guía
  const [facturaInputs, setFacturaInputs] = useState({});     // clave (guías separadas por coma) -> texto en edición
  const [facturaArchivos, setFacturaArchivos] = useState({}); // clave -> File (PDF) opcional
  const [facturaOcArchivos, setFacturaOcArchivos] = useState({}); // PDF de la OC del cliente por grupo
  const [facturaModo, setFacturaModo] = useState({});         // claveG cliente -> "todos" | "individual"
  const [guardandoFacturaGuia, setGuardandoFacturaGuia] = useState(null);
  const [grupoAbierto, setGrupoAbierto] = useState({});       // "fact-<clienteId>" | "bid-<clienteId>" -> bool

  // ── Bidones pendientes de retiro (campo "Bidón Pendiente de Entrega") ──
  const [bidonesPend, setBidonesPend] = useState(null);
  // ── Pedidos de la tienda en línea SumUp (prepedidos por validar) ──
  const [sumupPre, setSumupPre] = useState(null);       // filas de sumup_prepedidos (últimas 60)
  const [cargandoSumup, setCargandoSumup] = useState(false);
  const [errorSumup, setErrorSumup] = useState("");
  const [sumupEdit, setSumupEdit] = useState({});       // id -> formulario de validación
  const [sumupProc, setSumupProc] = useState(null);     // id en proceso
  const [sumupMsg, setSumupMsg] = useState(null);       // { ok, msg }
  const [cargandoBid, setCargandoBid] = useState(false);
  const [errorBid, setErrorBid] = useState("");
  const [guardandoBidonGuia, setGuardandoBidonGuia] = useState(null);
  const [bidonesCorrelativo, setBidonesCorrelativo] = useState({}); // clienteId -> texto correlativo de retiro

  // Aviso en "Nuevo pedido": el cliente elegido tiene bidones marcados para
  // retirar en su próximo pedido.
  // Desde nov-2026 muestra TODOS los bidones pendientes del cliente (no solo
  // los agendados) para gestionarlos al tomar el pedido.
  const [avisoBidones, setAvisoBidones] = useState(null); // { cantidad, guias, detalle:[{guia,cantidad,dias,fecha,chofer,agendado}] }
  const [retirarBidones, setRetirarBidones] = useState(true); // retirar los pendientes con este pedido
  const [retiroGuias, setRetiroGuias] = useState([]); // retiro de bidones: guías pendientes seleccionadas

  // ── Cobranza / gestión de cobro (Pago = No en el formulario de entrega) ──
  const [entregasMap, setEntregasMap] = useState({});   // guide -> dt_entregas (pedidos del dashboard)
  const [pedidoModal, setPedidoModal] = useState(null);  // { pedido, entrega } para el popup de detalle
  const [pedidoEdit, setPedidoEdit] = useState(null);
  const [itemsModal, setItemsModal] = useState([]);      // items editables en el modal
  const [guardandoPed, setGuardandoPed] = useState(false);
  const [okPed, setOkPed] = useState("");
  const [errPed, setErrPed] = useState("");
  const [enviandoDT, setEnviandoDT] = useState(false);
  const [cobranzas, setCobranzas] = useState(null);      // lista de gestión de cobro (null = no cargado)
  const [cargandoCob, setCargandoCob] = useState(false);
  const [errorCob, setErrorCob] = useState("");
  const [okCob, setOkCob] = useState("");
  const [filtroCob, setFiltroCob] = useState("pendientes"); // pendientes | gestionados | todos
  const [buscarCob, setBuscarCob] = useState("");           // texto de búsqueda en gestión de cobro
  const [guardandoCob, setGuardandoCob] = useState("");
  const [incobPanel, setIncobPanel] = useState(null);    // cliente_id con el panel "Declarar incobrable" abierto
  const [incobMotivo, setIncobMotivo] = useState("");  // id del pedido en proceso
  const [avisoDeuda, setAvisoDeuda] = useState(null);    // { guias:[], monto } alerta en Nuevo pedido
  const [cobExpand, setCobExpand] = useState({});        // cliente_id -> grupo expandido en Cobranzas
  const [cobroRespaldoPedido, setCobroRespaldoPedido] = useState(null); // id de pedido con panel de respaldo abierto
  const [cobroRespaldoArchivo, setCobroRespaldoArchivo] = useState(null); // File del comprobante (opcional)
  const [cobroFechaPago, setCobroFechaPago] = useState("");  // fecha REAL del pago al marcar Cobrado
  const [cobroMedio, setCobroMedio] = useState("transferencia"); // medio de pago al marcar Pagado
  const [cobroCuenta, setCobroCuenta] = useState("");        // cuenta de destino (cuentas_dinero.id)
  const [cuentasDinero, setCuentasDinero] = useState([]);    // cuentas donde entra el dinero
  const [adjuntoPedido, setAdjuntoPedido] = useState(null);  // pedido con panel "adjuntar comprobante" abierto
  const [adjuntoArchivo, setAdjuntoArchivo] = useState(null);
  const [mesExportCob, setMesExportCob] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" }).slice(0, 7));
  const [exportandoCob, setExportandoCob] = useState(false);
  const [fechaPagoEdit, setFechaPagoEdit] = useState({});    // pedidoId -> fecha en edición (cobros ya marcados)
  // Pago consolidado: una sola transferencia/factura que paga varios pedidos del mismo cliente.
  // { clienteId, sel: {pedidoId: bool}, fecha, medio, cuenta, archivo, docNumero }
  const [pagoGrupal, setPagoGrupal] = useState(null);

  // Mantenedor de productos (admin)
  const [productosAll, setProductosAll] = useState([]);
  const [cargandoProd, setCargandoProd] = useState(false);
  const [errorProd, setErrorProd] = useState("");
  const [buscarProd, setBuscarProd] = useState("");
  const [prodEdit, setProdEdit] = useState(null); // producto en edición (con _nuevo:true si es alta)
  const [guardandoProd, setGuardandoProd] = useState(false);
  const [okProd, setOkProd] = useState("");

  // Mantenedor de perfiles (admin)
  const [perfiles, setPerfiles] = useState([]);
  const [cargandoPerf, setCargandoPerf] = useState(false);
  const [errorPerf, setErrorPerf] = useState("");
  const [perfEdit, setPerfEdit] = useState(null); // perfil en edición
  const [guardandoPerf, setGuardandoPerf] = useState(false);
  const [okPerf, setOkPerf] = useState("");

  // ── Bloque 5: repetir última compra ────────────────────────
  const [repitiendo, setRepitiendo] = useState(false);
  const [avisoRepetir, setAvisoRepetir] = useState("");

  // ── Carga inicial de catálogos ─────────────────────────────
  useEffect(() => {
    if (!credsListas) {
      setCargando(false);
      return;
    }
    if (!session) {
      // Con RLS activo, los datos se leen autenticado: esperamos al login.
      setCargando(false);
      return;
    }
    setCargando(true);
    (async () => {
      // Supabase devuelve máximo 1000 filas por consulta. clientes y
      // domicilios superan eso, así que los traemos paginando en bloques.
      // (orden por id: sin orden fijo las páginas pueden repetir u omitir filas).
      const traerTabla = async (tabla, columnas) => {
        const { data, error } = await traerTodo(() =>
          supabase.from(tabla).select(columnas).order("id", { ascending: true }));
        if (error) throw error;
        return data;
      };

      const intentarCarga = async () => {
        const [cli, dom, p, t] = await Promise.all([
          traerTabla("clientes", "*"),
          traerTabla("domicilios", "id,cliente_id,identificador_dt,etiqueta,direccion,comuna,es_principal"),
          supabase.from("productos").select("*").eq("activo", true).order("nombre"),
          supabase.from("precio_tramos").select("*"),
        ]);
        if (p.error) throw p.error;
        if (t.error) throw t.error;
        cli.sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));
        setClientes(cli);
        setProductos(p.data || []);
        setTramos(t.data || []);
        setTodosDomicilios(dom);
      };

      // La carga inicial hace varias llamadas en paralelo; un hipo de red
      // intermitente puede tumbar una sola de ellas. Antes de mostrarle un
      // error al usuario, reintentamos un par de veces (lo mismo que lograba
      // recargar la página a mano, pero automático).
      const REINTENTOS = 2;
      for (let intento = 0; intento <= REINTENTOS; intento++) {
        try {
          await intentarCarga();
          setErrorCarga("");
          break;
        } catch (e) {
          if (intento === REINTENTOS) {
            setErrorCarga(mensajeError(e, "No se pudieron cargar los catálogos. Verifica tu conexión e intenta de nuevo."));
          } else {
            await new Promise((res) => setTimeout(res, 800 * (intento + 1)));
          }
        }
      }
      setCargando(false);
    })();
  }, [credsListas, session]);

  // ── Dashboard: pedidos del mes calendario seleccionado ─────
  async function cargarDashboard(per) {
    if (!credsListas || !session) return;
    setCargandoDash(true);
    setErrorDash("");
    try {
      const [y, m] = per.split("-").map(Number);
      const desde = new Date(y, m - 1, 1).toISOString();
      const hasta = new Date(y, m, 1).toISOString();
      const { data, error } = await traerTodo(() => supabase
        .from("pedidos")
        .select("*")
        .gte("created_at", desde)
        .lt("created_at", hasta)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false }));
      if (error) throw error;
      const peds = data || [];
      setPedidosMes(peds);
      // Entregas DT del período (para el popup y el estado de cobro en el listado)
      const guias = peds.map((p) => p.numero_guia).filter(Boolean);
      if (guias.length) {
        const mapa = {};
        const CH = 200;
        const lotes = [];
        for (let i = 0; i < guias.length; i += CH) lotes.push(guias.slice(i, i + CH));
        const resultados = await Promise.all(
          lotes.map((lote) => supabase.from("dt_entregas").select("*").in("guide", lote))
        );
        resultados.forEach(({ data: ents }) => {
          (ents || []).forEach((e) => { if (e.guide) mapa[e.guide] = e; });
        });
        setEntregasMap(mapa);
      } else {
        setEntregasMap({});
      }

      // Caja del mes (Efectivo a Rendir + Pendiente proveedor + Costo recargas).
      try { setCajaMes(await calcularCajaMes(per)); } catch { setCajaMes(null); }
    } catch (e) {
      setErrorDash(mensajeError(e, "No se pudo cargar el período."));
      setPedidosMes([]);
    } finally {
      setCargandoDash(false);
    }
  }
  useEffect(() => {
    if ((vista === "inicio" || vista === "pedidos") && rol !== "distribuidor" && rol !== "gerencial") cargarDashboard(periodo);
    if (vista === "inicio" && (rol === "admin" || rol === "operador") && session && credsListas) cargarEvolucion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista, periodo, credsListas, session, rol]);

  // ── Carga del dashboard gerencial (últimos 6 meses) ────────
  // Evolución mensual (últimos 6 meses) — versión liviana para admin/operador,
  // misma agregación que la sección "Evolución" del panel gerencial, más la
  // sumatoria de Compras (operativa) + Compra Proveedor por mes (línea, en vez
  // de conteo de pedidos).
  async function cargarEvolucion() {
    await cargarPreciosProveedor();
    if (!credsListas || !session) return;
    setCargandoEvo(true); setErrorEvo("");
    try {
      const ahora = new Date();
      const ini = new Date(ahora.getFullYear(), ahora.getMonth() - 5, 1);
      const desde = ini.toISOString();
      const { data: peds, error: ePed } = await traerTodo(() => supabase
        .from("pedidos")
        .select("created_at, monto_total, numero_guia, consume_plan")
        .gte("created_at", desde)
        .order("id", { ascending: true }));
      if (ePed) throw ePed;
      const pedidos = peds || [];
      const meses = [];
      for (let k = 5; k >= 0; k--) {
        const d = new Date(ahora.getFullYear(), ahora.getMonth() - k, 1);
        const key = d.toISOString().slice(0, 7);
        const lab = d.toLocaleDateString("es-CL", { month: "short" });
        meses.push({ key, label: lab.charAt(0).toUpperCase() + lab.slice(1, 3), count: 0, monto: 0, compras: 0 });
      }
      const idxMes = Object.fromEntries(meses.map((m, i) => [m.key, i]));
      pedidos.forEach((p) => {
        const key = (p.created_at || "").slice(0, 7);
        if (key in idxMes) {
          meses[idxMes[key]].count += 1;
          // Pedido con plan prepago: no es venta del mes (la venta es la factura del plan).
          if (!p.consume_plan) meses[idxMes[key]].monto += Number(p.monto_total) || 0;
        }
      });
      // Compras (operativa) + Compra Proveedor por mes, según la fecha en que el
      // chofer gestionó la entrega en DispatchTrack.
      const guias = [...new Set(pedidos.map((p) => p.numero_guia).filter(Boolean))];
      let ents = [];
      {
        const lotes = [];
        for (let i = 0; i < guias.length; i += 200) lotes.push(guias.slice(i, i + 200));
        const resultados = await Promise.all(
          lotes.map((lote) => supabase.from("dt_entregas").select("*").in("guide", lote))
        );
        resultados.forEach(({ data }) => { ents = ents.concat(data || []); });
      }
      const porGuia = {};
      ents.forEach((e) => {
        if (!e.guide) return;
        const t = e.gestionado_en ? new Date(e.gestionado_en).getTime() : 0;
        const prev = porGuia[e.guide];
        const tp = prev?.gestionado_en ? new Date(prev.gestionado_en).getTime() : -1;
        if (!prev || t >= tp) porGuia[e.guide] = e;
      });
      Object.values(porGuia).forEach((e) => {
        if (!e.gestionado_en) return;
        const key = new Date(e.gestionado_en).toISOString().slice(0, 7);
        if (!(key in idxMes)) return;
        let m = 0;
        if (esCompraNoRendicion(e)) m += montoCompra(e);
        if (esCompraProveedor(e)) m += montoCompraProveedor(e);
        if (m) meses[idxMes[key]].compras += m;
      });
      const mesActual = meses[meses.length - 1] || { count: 0, monto: 0, compras: 0 };
      setEvolucion({ meses, mesActual });
    } catch (e) {
      setErrorEvo(mensajeError(e, "No se pudo cargar la evolución mensual."));
      setEvolucion(null);
    } finally {
      setCargandoEvo(false);
    }
  }
  async function cargarGerencial() {
    if (!credsListas || !session) return;
    setCargandoGer(true);
    setErrorGer("");
    try {
      const ahora = new Date();
      const ini = new Date(ahora.getFullYear(), ahora.getMonth() - 5, 1);
      const desde = ini.toISOString();

      const { data: peds, error: ePed } = await traerTodo(() => supabase
        .from("pedidos")
        .select("id, created_at, monto_total, por_cobrar, domicilio_id, numero_guia, consume_plan")
        .gte("created_at", desde)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true }));
      if (ePed) throw ePed;
      const pedidos = peds || [];

      // Ítems de esos pedidos (para el mix de productos)
      let itemsMix = [];
      const ids = pedidos.map((p) => p.id);
      if (ids.length) {
        const CHUNK = 200;
        const lotes = [];
        for (let i = 0; i < ids.length; i += CHUNK) lotes.push(ids.slice(i, i + CHUNK));
        const resultados = await Promise.all(
          lotes.map((lote) => supabase.from("pedido_items").select("nombre, codigo, cantidad, subtotal, pedido_id").in("pedido_id", lote))
        );
        resultados.forEach(({ data: it, error: eIt }) => {
          if (eIt) throw eIt;
          itemsMix = itemsMix.concat(it || []);
        });
      }

      // 1) Evolución mensual: últimos 6 meses
      const meses = [];
      for (let k = 5; k >= 0; k--) {
        const d = new Date(ahora.getFullYear(), ahora.getMonth() - k, 1);
        const key = d.toISOString().slice(0, 7);
        const lab = d.toLocaleDateString("es-CL", { month: "short" });
        meses.push({ key, label: lab.charAt(0).toUpperCase() + lab.slice(1, 3), count: 0, monto: 0 });
      }
      const idxMes = Object.fromEntries(meses.map((m, i) => [m.key, i]));
      pedidos.forEach((p) => {
        const key = (p.created_at || "").slice(0, 7);
        if (key in idxMes) {
          meses[idxMes[key]].count += 1;
          // Pedido con plan prepago: no es venta del mes (la venta es la factura del plan).
          if (!p.consume_plan) meses[idxMes[key]].monto += Number(p.monto_total) || 0;
        }
      });

      // 2) Mix de productos (por cantidad y valor)
      const mapProd = {};
      itemsMix.forEach((it) => {
        const nom = it.nombre || it.codigo || "—";
        if (!mapProd[nom]) mapProd[nom] = { nombre: nom, cantidad: 0, valor: 0 };
        mapProd[nom].cantidad += Number(it.cantidad) || 0;
        mapProd[nom].valor += Number(it.subtotal) || 0;
      });
      const mix = Object.values(mapProd).sort((a, b) => b.cantidad - a.cantidad).slice(0, 7);

      // 3) Pedidos por comuna (vía domicilio → comuna)
      // Pedidos por comuna — normalizamos para fusionar variantes ("Providencia"
      // y "providencia" cuentan como una). La etiqueta visible es la variante más
      // frecuente (y, a igualdad, la mejor capitalizada).
      const normComuna = (s) => String(s || "")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // quita acentos
        .toLowerCase().replace(/\s+/g, " ").trim();
      const mapCom = {};
      pedidos.forEach((p) => {
        const dom = domPorId[p.domicilio_id];
        const raw = (dom && dom.comuna && String(dom.comuna).trim()) ? String(dom.comuna).trim() : "Sin comuna";
        const key = normComuna(raw) || "sin comuna";
        if (!mapCom[key]) mapCom[key] = { count: 0, labels: {} };
        mapCom[key].count += 1;
        mapCom[key].labels[raw] = (mapCom[key].labels[raw] || 0) + 1;
      });
      const empiezaMayus = (s) => /^[A-ZÁÉÍÓÚÑ]/.test(s) ? 0 : 1;
      const comunas = Object.values(mapCom)
        .map((g) => {
          const label = Object.entries(g.labels)
            .sort((a, b) => b[1] - a[1] || empiezaMayus(a[0]) - empiezaMayus(b[0]) || a[0].localeCompare(b[0]))[0][0];
          return { comuna: label, count: g.count };
        })
        .sort((a, b) => b.count - a.count);

      // KPIs del mes actual
      const mesActual = meses[meses.length - 1] || { count: 0, monto: 0 };
      const porCobrarMes = pedidos
        .filter((p) => (p.created_at || "").slice(0, 7) === hoyPeriodo() && p.por_cobrar)
        .reduce((s, p) => s + (Number(p.monto_total) || 0), 0);
      const ticket = mesActual.count ? Math.round(mesActual.monto / mesActual.count) : 0;

      // Deuda vencida +30 días (histórico): entregas Pago=No no cobradas, gestionadas hace +30 días
      let venc30 = { monto: 0, count: 0 };
      try {
        const { data: ents } = await traerTodo(() => supabase
          .from("dt_entregas").select("*")
          .not("gestionado_en", "is", null)
          .order("gestionado_en", { ascending: false })
          .order("dispatch_id", { ascending: false }));
        const pagoNo = (ents || []).filter((e) => esPagoNo(e));
        const guias = [...new Set(pagoNo.map((e) => e.guide).filter(Boolean))];
        const entByGuide = {};
        pagoNo.forEach((e) => { if (e.guide) entByGuide[e.guide] = e; });
        let pp = [];
        {
          const lotes = [];
          for (let i = 0; i < guias.length; i += 200) lotes.push(guias.slice(i, i + 200));
          const resultados = await Promise.all(
            lotes.map((lote) => supabase.from("pedidos").select("numero_guia, monto_total, cobro_cobrado, cobro_incobrable, cobro_abonado").in("numero_guia", lote).or("consume_plan.is.null,consume_plan.eq.false"))
          );
          resultados.forEach(({ data }) => { pp = pp.concat(data || []); });
        }
        const ahora = Date.now();
        pp.forEach((p) => {
          if (p.cobro_cobrado || p.cobro_incobrable) return;
          const e = entByGuide[p.numero_guia];
          const g = e?.gestionado_en ? new Date(e.gestionado_en).getTime() : null;
          const saldoP = Math.max(0, (Number(p.monto_total) || 0) - (Number(p.cobro_abonado) || 0));
          if (g && saldoP > 0 && (ahora - g) > 30 * 86400000) { venc30.monto += saldoP; venc30.count += 1; }
        });
      } catch { /* si falla, dejamos venc30 en cero */ }

      // ── Caja del mes: Efectivo a Rendir y Pendiente de pago a proveedor ──
      const { efectivo, provPendiente, provResumen } = await calcularCajaMes(hoyPeriodo());

      setGer({ meses, mix, comunas, mesActual, porCobrarMes, ticket, venc30, efectivo, provPendiente, provResumen });
    } catch (e) {
      setErrorGer(mensajeError(e, "No se pudo cargar el panel gerencial."));
      setGer(null);
    } finally {
      setCargandoGer(false);
    }
  }
  useEffect(() => {
    if (rol === "gerencial" && vista === "inicio") cargarGerencial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rol, vista, session, todosDomicilios]);

  // ── Mantenedor de deudas a proveedor (admin/operador) ──────
  // Muestra TODAS las facturas de proveedor pendientes, sin importar el mes en que se
  // generaron (antes sólo mostraba las del mes en curso y las deudas de meses anteriores
  // "desaparecían" de esta pantalla al cambiar de mes aunque siguieran sin pagarse).
  // Ventana: últimos 12 meses hacia atrás desde hoy, para acotar el volumen de datos
  // sin perder facturas pendientes recientes.
  async function cargarDeudasProv() {
    setCargandoDeudas(true); setErrorDeudas("");
    try {
      await cargarPreciosProveedor(true);
      setPreciosProv([...PRECIOS_PROV]);
      const hoy = new Date();
      const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 11, 1).toISOString().slice(0, 10);
      const { data: peds, error: ePed } = await traerTodo(() => supabase
        .from("pedidos")
        .select("created_at, numero_guia")
        .gte("created_at", desde)
        .order("id", { ascending: true }));
      if (ePed) throw ePed;
      const mesPorGuia = {}; // guía → mes de origen (mes del pedido, no el mes actual)
      const creadoPorGuia = {}; // guía → created_at del pedido (respaldo de la fecha de la deuda)
      const guias = [];
      const vistos = new Set();
      (peds || []).forEach((p) => {
        if (!p.numero_guia) return;
        const m = (p.created_at || "").slice(0, 7);
        if (!mesPorGuia[p.numero_guia]) mesPorGuia[p.numero_guia] = m;
        if (!creadoPorGuia[p.numero_guia]) creadoPorGuia[p.numero_guia] = p.created_at;
        if (!vistos.has(p.numero_guia)) { vistos.add(p.numero_guia); guias.push(p.numero_guia); }
      });
      let entsMes = [];
      {
        const lotes = [];
        for (let i = 0; i < guias.length; i += 200) lotes.push(guias.slice(i, i + 200));
        const resultados = await Promise.all(
          lotes.map((lote) => supabase.from("dt_entregas").select("*").in("guide", lote))
        );
        resultados.forEach(({ data }) => { entsMes = entsMes.concat(data || []); });
      }
      const porGuia = {};
      entsMes.forEach((e) => {
        if (!e.guide) return;
        const t = e.gestionado_en ? new Date(e.gestionado_en).getTime() : 0;
        const prev = porGuia[e.guide];
        const tp = prev?.gestionado_en ? new Date(prev.gestionado_en).getTime() : -1;
        if (!prev || t >= tp) porGuia[e.guide] = e;
      });
      // Pagos ya registrados en la app (fuente de verdad del "pagado") — sin filtrar por
      // mes: un pago o abono registrado en cualquier momento debe reflejarse siempre.
      const pagosMap = {};
      try {
        const { data: pgs } = await supabase.from("pagos_proveedor").select("*");
        (pgs || []).forEach((p) => { pagosMap[normGuia(p.numero_guia)] = p; });
      } catch { /* tabla aún no creada */ }
      const lista = [];
      Object.values(porGuia).forEach((e) => {
        const gN = normGuia(e.guide);
        if (EXCLUIR_GUIAS.has(gN)) return;
        if (!esCompraProveedor(e)) return;
        const pago = pagosMap[gN];
        const pagadoApp = !!(pago && pago.pagado);
        const pagadoDT = !FORZAR_PENDIENTE.has(gN) && esCompraProvPagada(e);
        const det = detalleMontoProveedor(e);
        const monto = det.monto;
        const abonado = Number(pago?.abonado) || 0;
        // La deuda se genera cuando el chofer cierra la "Compra Proveedor" en DispatchTrack.
        const fDeuda = parseFechaDT(e.gestionado_en) || parseFechaDT(e.arrived_at) || parseFechaDT(creadoPorGuia[e.guide]);
        lista.push({
          origenMonto: det.origen,
          cant: det.cant,
          precios: det.precios,
          fecha_deuda: fDeuda ? fDeuda.toISOString() : null,
          fecha_deuda_txt: fDeuda ? fechaSantiago(fDeuda) : "—",
          mes_deuda: fDeuda ? mesSantiago(fDeuda) : (mesPorGuia[e.guide] || pago?.mes || hoyPeriodo()),
          numero_guia: e.guide,
          proveedor: nombreProveedor(e),
          monto,
          abonado,
          saldo: Math.max(0, monto - abonado),
          chofer: CHOFER_OVERRIDE[gN] || (e.chofer || "").trim() || "Sin chofer",
          mes: mesPorGuia[e.guide] || pago?.mes || hoyPeriodo(),
          pagado: pagadoApp || pagadoDT,
          origenPago: pagadoApp ? "app" : (pagadoDT ? "dispatchtrack" : null),
          fecha_pago: pago?.fecha_pago || null,
          pagado_por: pago?.pagado_por || null,
          respaldo_path: pago?.respaldo_path || null,
        });
      });
      // Compras del menú Compras (app): misma lista, pagables y abonables igual que las de DT.
      const comprasApp = await cargarComprasApp(null);
      comprasApp.forEach((c) => {
        if (!(Number(c.total) > 0)) return; // por foto sin total: se completa primero en Compras
        const gN = normGuia(c.numero);
        const pago = pagosMap[gN];
        const pagadoApp = !!(pago && pago.pagado);
        const pagadoReg = c.estado_pago === "pagado";
        const abonado = Number(pago?.abonado) || 0;
        const monto = Number(c.total) || 0;
        const fD = parseFechaDT(String(c.fecha) + "T12:00:00-03:00");
        lista.push({
          origenMonto: "compra", cant: null, precios: null,
          detalleCompra: detalleCompraApp(c) + (c.clasificacion === "general" ? " · compra general" : ""),
          fecha_deuda: fD ? fD.toISOString() : null,
          fecha_deuda_txt: fD ? fechaSantiago(fD) : String(c.fecha),
          mes_deuda: String(c.fecha).slice(0, 7),
          // Mismo nombre que usa DT para agrupar con sus compras antiguas (p. ej. "699-1 - Aguas Altas").
          numero_guia: c.numero, proveedor: PROVEEDORES_COMPRA.find((x) => x.label.toLowerCase() === String(c.proveedor_nombre).toLowerCase())?.value || c.proveedor_nombre, monto, abonado,
          saldo: Math.max(0, monto - abonado),
          chofer: (c.comprador || "").trim() || "Sin chofer",
          mes: String(c.fecha).slice(0, 7),
          pagado: pagadoApp || pagadoReg,
          origenPago: pagadoApp ? "app" : (pagadoReg ? "compra" : null),
          fecha_pago: pago?.fecha_pago || c.fecha_pago || null,
          pagado_por: pago?.pagado_por || c.registrado_por || null,
          respaldo_path: pago?.respaldo_path || null,
          esCompraApp: true,
        });
      });
      lista.sort((a, b) => Number(a.pagado) - Number(b.pagado) || String(b.fecha_deuda || "").localeCompare(String(a.fecha_deuda || "")) || b.monto - a.monto);
      setDeudasProv(lista);
    } catch (e) {
      setErrorDeudas(mensajeError(e, "No se pudieron cargar las deudas."));
      setDeudasProv(null);
    } finally {
      setCargandoDeudas(false);
    }
  }
  // Guarda precios de un proveedor ('*' = general) como nueva vigencia (no pisa la historia).
  async function guardarPrecioProv(proveedor) {
    const ed = editPrecio[proveedor] || {};
    const fila = { proveedor, vigente_desde: ed.vigente_desde || new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" }), actualizado_por: perfilNombre || null };
    let alguno = false;
    for (const { k, label } of CAMPOS_PRECIO_PROV) {
      const v = ed[k];
      if (v === undefined || v === "") { fila[k] = null; continue; }
      const n = Math.round(Number(v));
      if (!Number.isFinite(n) || n < 0) { setMsgPrecio(`Precio inválido en ${label}.`); return; }
      fila[k] = n; alguno = true;
    }
    if (proveedor === "*" && CAMPOS_PRECIO_PROV.some(({ k }) => fila[k] == null)) { setMsgPrecio("El precio general debe tener los 4 valores."); return; }
    if (!alguno) { setMsgPrecio("Ingresa al menos un precio (los vacíos usan el general)."); return; }
    setGuardandoPrecio(proveedor); setMsgPrecio("");
    try {
      const { error } = await supabase.from("precios_proveedor").insert(fila);
      if (error) throw error;
      setEditPrecio((prev) => { const n = { ...prev }; delete n[proveedor]; return n; });
      setMsgPrecio(`Precios de ${proveedor === "*" ? "General" : proveedor} guardados desde ${fila.vigente_desde.split("-").reverse().join("-")}.`);
      await cargarDeudasProv();
    } catch (e) {
      setMsgPrecio(mensajeError(e, "No se pudo guardar el precio."));
    } finally {
      setGuardandoPrecio("");
    }
  }
  // ── Cuenta corriente Fine ──
  // Cargos: ítems entregados en pedidos marcados "Pedido de Fine" × valor por ítem (vista fine_despachos).
  // Abonos: pagos de Fine en dinero y usos de esa deuda como crédito para pagar recargas a Aguafine.
  async function cargarFine() {
    setCargandoFine(true); setErrorFine("");
    try {
      const [{ data: ds, error: eD }, { data: ms, error: eM }] = await Promise.all([
        supabase.from("fine_despachos").select("*").order("created_at", { ascending: true }),
        supabase.from("fine_movimientos").select("*").order("fecha", { ascending: false }),
      ]);
      if (eD) throw eD;
      if (eM) throw eM;
      setFineDesp(ds || []);
      setFineMov(ms || []);
    } catch (e) {
      setErrorFine(mensajeError(e, "No se pudo cargar la cuenta de Fine."));
      setFineDesp(null);
    } finally {
      setCargandoFine(false);
    }
  }
  // Excel descargable con el detalle de la cuenta Fine (reemplaza la lista en pantalla).
  async function descargarExcelFine(filas) {
    setDescargandoFine(true); setErrorFine("");
    try {
      const guias = filas.map((f) => f.numero_guia).filter(Boolean);
      const [{ data: peds, error: eP }, { data: ents, error: eE }] = await Promise.all([
        supabase.from("pedidos")
          .select("numero_guia, created_at, fecha_min_entrega, observacion, creado_por, cliente_id, domicilio_id")
          .in("numero_guia", guias),
        supabase.from("dt_entregas")
          .select("guide, chofer, truck_identifier, recibido_por, arrived_at, gestionado_en, substatus, medio_pago, items, latitude, longitude")
          .in("guide", guias),
      ]);
      if (eP) throw eP;
      if (eE) throw eE;
      const pedPorGuia = {};
      (peds || []).forEach((p) => { pedPorGuia[p.numero_guia] = p; });
      const entPorGuia = {};
      (ents || []).forEach((e) => {
        const t = e.gestionado_en ? new Date(e.gestionado_en).getTime() : 0;
        const prev = entPorGuia[e.guide];
        const tp = prev?.gestionado_en ? new Date(prev.gestionado_en).getTime() : -1;
        if (!prev || t >= tp) entPorGuia[e.guide] = e;
      });
      const cliIds = [...new Set((peds || []).map((p) => p.cliente_id).filter(Boolean))];
      const domIds = [...new Set((peds || []).map((p) => p.domicilio_id).filter(Boolean))];
      const [{ data: clis }, { data: doms }] = await Promise.all([
        cliIds.length ? supabase.from("clientes").select("id, codigo_cliente, telefono").in("id", cliIds) : Promise.resolve({ data: [] }),
        domIds.length ? supabase.from("domicilios").select("id, direccion, comuna").in("id", domIds) : Promise.resolve({ data: [] }),
      ]);
      const cliPorId = {}; (clis || []).forEach((c) => { cliPorId[c.id] = c; });
      const domPorId = {}; (doms || []).forEach((d) => { domPorId[d.id] = d; });

      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      wb.creator = perfilNombre || "Aquatrisq";
      const AZUL = "FF1F4E78";
      const cab = (ws, fila) => {
        ws.getRow(fila).eachCell((c) => {
          c.font = { name: "Arial", bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
          c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
          c.alignment = { vertical: "middle", wrapText: true };
        });
        ws.getRow(fila).height = 30;
      };
      const titulo = (ws, txt) => {
        ws.getCell("A1").value = txt;
        ws.getCell("A1").font = { name: "Arial", bold: true, size: 13, color: { argb: AZUL } };
      };
      // ExcelJS guarda las fechas en UTC: las corremos a la hora local del navegador (Chile).
      const fecha = (v) => {
        if (!v) return null;
        const d = new Date(v);
        return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() - d.getTimezoneOffset() * 60000);
      };
      const pesos = '"$"#,##0';
      const movs = fineMov || [];
      const totPagos = movs.filter((m) => m.tipo === "pago").reduce((a, m) => a + (Number(m.monto) || 0), 0);
      const totCred = movs.filter((m) => m.tipo === "credito_recarga").reduce((a, m) => a + (Number(m.monto) || 0), 0);

      const ultD = 3 + filas.length;   // última fila de datos en "Despachos Fine"
      const tot = ultD + 1;            // fila de totales
      // Hoja Resumen (primera)
      const wsR = wb.addWorksheet("Resumen");
      titulo(wsR, "Cuenta Fine — Aquatrisq");
      wsR.getCell("A2").value = `Generado el ${new Date().toLocaleString("es-CL")} por ${perfilNombre || "—"}`;
      wsR.getCell("A2").font = { name: "Arial", italic: true, size: 9 };
      wsR.getColumn(1).width = 44; wsR.getColumn(2).width = 16;
      wsR.getRow(4).values = ["Concepto", "Valor"];
      cab(wsR, 4);
      const lineas = [
        ["Despachos de Fine", { formula: `COUNTA('Despachos Fine'!A4:A${ultD})` }, null],
        ["Ítems entregados", { formula: `'Despachos Fine'!R${tot}` }, null],
        [`Total generado (Fine ${CLP(800)} / Mini Market ${CLP(400)} por ítem)`, { formula: `'Despachos Fine'!S${tot}` }, pesos],
        ["Pagado por Fine", totPagos, pesos],
        ["Usado como crédito en recargas Aguafine", totCred, pesos],
        ["Fine nos debe hoy", { formula: "B7-B8-B9" }, pesos],
      ];
      lineas.forEach(([a, b, fmt], i) => {
        const r = 5 + i;
        wsR.getCell(r, 1).value = a; wsR.getCell(r, 2).value = b;
        if (fmt) wsR.getCell(r, 2).numFmt = fmt;
        wsR.getRow(r).font = { name: "Arial", size: 10, bold: i === lineas.length - 1 };
      });

      // Hoja Despachos
      const wsD = wb.addWorksheet("Despachos Fine", { views: [{ state: "frozen", xSplit: 1, ySplit: 3 }] });
      titulo(wsD, `Despachos por cuenta de Fine · ${CLP(800)} por ítem entregado (Mini Market ${CLP(400)})`);
      const colsD = [
        ["N° Guía", 11], ["Creado", 16], ["Fecha programada", 12], ["Cód. cliente", 10], ["Cliente", 30], ["Teléfono", 13],
        ["Dirección", 32], ["Comuna", 14], ["Observación", 26], ["Creado por", 13], ["Resultado DT", 12], ["Chofer", 13],
        ["Patente", 9], ["Entregado (DT)", 16], ["Recibido por", 16], ["Medio pago (DT)", 18], ["Detalle entregado / pedido", 34],
        ["Ítems entregados", 10], ["Valor ($)", 11], ["Cubierto ($)", 11], ["Saldo ($)", 11], ["Estado pago", 13], ["Latitud", 11], ["Longitud", 11], ["Tipo despacho", 16],
      ];
      wsD.getRow(3).values = colsD.map((c) => c[0]);
      colsD.forEach((c, i) => { wsD.getColumn(i + 1).width = c[1]; });
      cab(wsD, 3);
      filas.forEach((f, i) => {
        const p = pedPorGuia[f.numero_guia] || {};
        const e = entPorGuia[f.numero_guia] || {};
        const c = cliPorId[p.cliente_id] || {};
        const d = domPorId[p.domicilio_id] || {};
        const det = Array.isArray(e.items)
          ? e.items.map((x) => `${x.delivered_quantity ?? 0}/${x.original_quantity ?? x.quantity ?? 0} ${x.name || x.description || ""}`.trim()).join("; ")
          : "";
        const r = 4 + i;
        wsD.getRow(r).values = [
          f.numero_guia, fecha(p.created_at), fecha(p.fecha_min_entrega), c.codigo_cliente || "", f.cliente || "", c.telefono || "",
          d.direccion || "", d.comuna || "", p.observacion || "", p.creado_por || "", e.substatus || (f.gestionado ? "" : "En ruta"),
          e.chofer || f.chofer || "", e.truck_identifier || "", fecha(e.gestionado_en || e.arrived_at), (e.recibido_por || "").trim(),
          e.medio_pago || "", det, Number(f.items) || 0, null, Number(f.cubierto) || 0, null,
          !f.gestionado ? "En ruta" : f.pend === 0 ? "Pagado" : f.cubierto > 0 ? "Parcial" : "Pendiente",
          e.latitude ? Number(e.latitude) : null, e.longitude ? Number(e.longitude) : null,
          f.fine_minimarket ? "Fine Mini Market" : "Fine",
        ];
        wsD.getCell(r, 19).value = { formula: `R${r}*${Number(f.valor_item) || (f.fine_minimarket ? 400 : 800)}` };
        wsD.getCell(r, 21).value = { formula: `S${r}-T${r}` };
      });
      wsD.getCell(tot, 17).value = "Total";
      ["R", "S", "T", "U"].forEach((col) => { wsD.getCell(`${col}${tot}`).value = { formula: `SUM(${col}4:${col}${ultD})` }; });
      wsD.getRow(tot).font = { name: "Arial", bold: true, size: 10 };
      for (let r = 4; r <= ultD; r++) wsD.getRow(r).font = { name: "Arial", size: 10 };
      wsD.getColumn(2).numFmt = "dd-mm-yyyy hh:mm";
      wsD.getColumn(3).numFmt = "dd-mm-yyyy";
      wsD.getColumn(14).numFmt = "dd-mm-yyyy hh:mm";
      [19, 20, 21].forEach((n) => { wsD.getColumn(n).numFmt = pesos; });
      wsD.getCell(tot + 2, 1).value = "Cubierto/Saldo: los pagos y créditos de Fine se aplican del despacho más antiguo al más nuevo.";
      wsD.getCell(tot + 2, 1).font = { name: "Arial", italic: true, size: 9 };
      wsD.autoFilter = { from: "A3", to: `Y${ultD}` };

      // Hoja Movimientos
      const wsM = wb.addWorksheet("Movimientos");
      titulo(wsM, "Pagos de Fine y uso como crédito en recargas Aguafine");
      wsM.getRow(3).values = ["Fecha", "Tipo", "Guía compra Aguafine", "Monto ($)", "Registrado por", "Nota"];
      [16, 30, 16, 12, 20, 30].forEach((w, i) => { wsM.getColumn(i + 1).width = w; });
      cab(wsM, 3);
      movs.forEach((m, i) => {
        wsM.getRow(4 + i).values = [fecha(m.fecha), m.tipo === "pago" ? "Pago de Fine" : "Crédito aplicado a compra Aguafine", m.guia_proveedor || "", Number(m.monto) || 0, m.registrado_por || "", m.nota || ""];
        wsM.getRow(4 + i).font = { name: "Arial", size: 10 };
      });
      wsM.getColumn(1).numFmt = "dd-mm-yyyy hh:mm";
      wsM.getColumn(4).numFmt = pesos;
      if (movs.length) {
        const tM = 4 + movs.length;
        wsM.getCell(tM, 3).value = "Total";
        wsM.getCell(tM, 4).value = { formula: `SUM(D4:D${tM - 1})` };
        wsM.getRow(tM).font = { name: "Arial", bold: true, size: 10 };
      } else {
        wsM.getCell("A4").value = "Sin movimientos registrados.";
      }

      // Hoja Compras Aguafine pendientes
      const compras = (deudasProv || []).filter((x) => /fine/i.test(x.proveedor || "") && !x.pagado);
      const wsC = wb.addWorksheet("Compras Aguafine pend.");
      titulo(wsC, "Compras a Aguafine pendientes (se pueden pagar con crédito Fine)");
      wsC.getRow(3).values = ["N° Guía", "Mes", "Chofer", "Monto compra ($)", "Abonado ($)", "Saldo ($)"];
      [11, 10, 14, 14, 12, 12].forEach((w, i) => { wsC.getColumn(i + 1).width = w; });
      cab(wsC, 3);
      compras.forEach((x, i) => {
        const r = 4 + i;
        wsC.getRow(r).values = [x.numero_guia, x.mes, x.chofer, Number(x.monto) || 0, Number(x.abonado) || 0, null];
        wsC.getCell(r, 6).value = { formula: `D${r}-E${r}` };
        wsC.getRow(r).font = { name: "Arial", size: 10 };
      });
      [4, 5, 6].forEach((n) => { wsC.getColumn(n).numFmt = pesos; });
      if (compras.length) {
        const tC = 4 + compras.length;
        wsC.getCell(tC, 3).value = "Total";
        ["D", "E", "F"].forEach((col) => { wsC.getCell(`${col}${tC}`).value = { formula: `SUM(${col}4:${col}${tC - 1})` }; });
        wsC.getRow(tC).font = { name: "Arial", bold: true, size: 10 };
      } else {
        wsC.getCell("A4").value = "No hay compras pendientes a Aguafine.";
      }

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Cuenta_Fine_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) {
      setErrorFine(mensajeError(e, "No se pudo generar el Excel."));
    } finally {
      setDescargandoFine(false);
    }
  }
  function abrirFineModal(data) {
    setFineModal(data);
    setFineMonto(data.montoSugerido ? String(data.montoSugerido) : "");
    setFineNota("");
    setErrorFine(""); setOkFine("");
  }
  async function confirmarFine() {
    if (!fineModal) return;
    const monto = Math.round(Number(fineMonto) || 0);
    if (monto <= 0) { setErrorFine("Ingresa un monto mayor a 0."); return; }
    if (monto > fineModal.maximo) { setErrorFine(`El monto supera el máximo permitido (${CLP(fineModal.maximo)}).`); return; }
    setGuardandoFine(true); setErrorFine("");
    try {
      if (fineModal.tipo === "pago") {
        const { error } = await supabase.rpc("fine_registrar_pago", { p_monto: monto, p_nota: fineNota || null });
        if (error) throw error;
        setOkFine(`Pago de Fine por ${CLP(monto)} registrado.`);
      } else {
        const c = fineModal.compra;
        const { error } = await supabase.rpc("fine_usar_credito", {
          p_guia: c.numero_guia, p_proveedor: c.proveedor, p_chofer: c.chofer, p_mes: c.mes,
          p_monto_compra: Math.round(c.monto), p_monto: monto, p_nota: fineNota || null,
        });
        if (error) throw error;
        setOkFine(`Crédito Fine de ${CLP(monto)} aplicado a la compra ${c.numero_guia}.`);
      }
      setFineModal(null);
      await Promise.all([cargarFine(), cargarDeudasProv()]);
    } catch (e) {
      setErrorFine(mensajeError(e, "No se pudo registrar el movimiento."));
    } finally {
      setGuardandoFine(false);
    }
  }

  // ── Facturas por emitir: pedidos cerrados subestado "Venta" con Tipo de Documento = Factura ──
  // Facturas por emitir: filtro server-side por substatus="Venta" y por fecha,
  // en vez de traer TODAS las entregas de 12 meses (causa principal de la lentitud).
  async function cargarFacturasPend() {
    setCargandoFact(true); setErrorFact("");
    try {
      const hoy = new Date();
      const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 8, 1).toISOString().slice(0, 10);
      const { data: peds, error: ePed } = await traerTodo(() => supabase
        .from("pedidos")
        .select("id, numero_guia, cliente_id, domicilio_id, monto_total, rut_factura, numero_documento_emitido, documento_emitido_en, documento_emitido_url, factura_no_requerida, factura_diferida, tipo_documento, documento_inmediato, created_at, cobro_cobrado, cobro_fecha_pago, cobro_medio_pago, cobro_respaldo_path, cobro_incobrable, consume_plan")
        .gte("created_at", desde)
        .order("id", { ascending: true }));
      if (ePed) throw ePed;
      const pedPorGuia = {};
      const guias = [];
      (peds || []).forEach((p) => {
        if (!p.numero_guia) return;
        pedPorGuia[p.numero_guia] = p;
        guias.push(p.numero_guia);
      });
      // Solo pedimos las columnas que necesitamos (evitamos "select *" con el
      // JSON completo de respuestas para todo lo que no sea Venta con factura).
      let ents = [];
      {
        const lotes = [];
        for (let i = 0; i < guias.length; i += 200) lotes.push(guias.slice(i, i + 200));
        const resultados = await Promise.all(
          lotes.map((lote) => supabase.from("dt_entregas").select("guide, substatus, gestionado_en, raw").in("guide", lote))
        );
        resultados.forEach(({ data }) => { ents = ents.concat(data || []); });
      }
      const entPorGuia = {};
      ents.forEach((e) => {
        if (!e.guide) return;
        const prev = entPorGuia[e.guide];
        const t = e.gestionado_en ? new Date(e.gestionado_en).getTime() : 0;
        const tp = prev?.gestionado_en ? new Date(prev.gestionado_en).getTime() : -1;
        if (!prev || t >= tp) entPorGuia[e.guide] = e;
      });
      const lista = [];
      Object.values(entPorGuia).forEach((e) => {
        const p = pedPorGuia[e.guide];
        if (!p) return;
        if (!esVentaConFactura(e, p)) return;
        const gestionadoEn = e.gestionado_en ? new Date(e.gestionado_en) : null;
        const dias = gestionadoEn ? Math.floor((Date.now() - gestionadoEn.getTime()) / 86400000) : 0;
        lista.push({
          numero_guia: p.numero_guia,
          pedidoId: p.id,
          cliente_id: p.cliente_id,
          domicilio_id: p.domicilio_id,
          monto: montoEntrega(e) || Number(p.monto_total) || 0,
          numeroRef: numeroDocRefDT(e),
          rutFactura: p.rut_factura || "",
          gestionadoEn,
          dias,
          numero_documento_emitido: p.numero_documento_emitido || "",
          documento_emitido_en: p.documento_emitido_en || null,
          documento_emitido_url: p.documento_emitido_url || null,
          factura_no_requerida: !!p.factura_no_requerida,
          factura_diferida: !!p.factura_diferida,
          monto_total: Number(p.monto_total) || 0,
          cobro_cobrado: !!p.cobro_cobrado,
          cobro_fecha_pago: p.cobro_fecha_pago || null,
          cobro_medio_pago: p.cobro_medio_pago || null,
          cobro_respaldo_path: p.cobro_respaldo_path || null,
          cobro_incobrable: !!p.cobro_incobrable,
          consume_plan: !!p.consume_plan,
        });
      });
      // Facturas pedidas al momento del pedido: entran de inmediato, sin esperar
      // a que DispatchTrack cierre la entrega como "Venta".
      const yaEnLista = new Set(lista.map((f) => f.numero_guia));
      (peds || []).forEach((p) => {
        if (!p.numero_guia || !p.documento_inmediato || p.tipo_documento !== "factura" || yaEnLista.has(p.numero_guia)) return;
        const creado = p.created_at ? new Date(p.created_at) : null;
        // Si DispatchTrack ya cerró la entrega como venta (aunque el chofer haya
        // marcado "Boleta / Voucher"), el pedido está entregado: no es anticipada.
        const entDT = entPorGuia[p.numero_guia];
        const entregadoDT = entregaGestionada(entDT) && /^venta/i.test((entDT?.substatus || "").trim());
        const gestDT = entregadoDT && entDT.gestionado_en ? new Date(entDT.gestionado_en) : null;
        lista.push({
          numero_guia: p.numero_guia,
          pedidoId: p.id,
          cliente_id: p.cliente_id,
          domicilio_id: p.domicilio_id,
          monto: Number(p.monto_total) || 0,
          numeroRef: "",
          rutFactura: p.rut_factura || "",
          dias: gestDT ? Math.floor((Date.now() - gestDT.getTime()) / 86400000) : (creado ? Math.floor((Date.now() - creado.getTime()) / 86400000) : 0),
          gestionadoEn: gestDT,
          anticipada: !entregadoDT,
          creadoEn: creado,
          numero_documento_emitido: p.numero_documento_emitido || "",
          documento_emitido_en: p.documento_emitido_en || null,
          documento_emitido_url: p.documento_emitido_url || null,
          factura_no_requerida: !!p.factura_no_requerida,
          factura_diferida: !!p.factura_diferida,
          monto_total: Number(p.monto_total) || 0,
          cobro_cobrado: !!p.cobro_cobrado,
          cobro_fecha_pago: p.cobro_fecha_pago || null,
          cobro_medio_pago: p.cobro_medio_pago || null,
          cobro_respaldo_path: p.cobro_respaldo_path || null,
          cobro_incobrable: !!p.cobro_incobrable,
          consume_plan: !!p.consume_plan,
        });
      });
      lista.sort((a, b) => b.dias - a.dias);
      setFacturasPend(lista);
    } catch (e) {
      setErrorFact(mensajeError(e, "No se pudieron cargar las facturas por emitir."));
      setFacturasPend(null);
    } finally {
      setCargandoFact(false);
    }
  }
  // ── Documentos inmediatos: el cliente pidió boleta o factura al hacer el pedido ──
  // Consulta liviana (solo pedidos marcados), se refresca sola cada 2 minutos para
  // que la alerta aparezca sin esperar a DispatchTrack.
  async function cargarDocsInm() {
    setCargandoBol(true);
    try {
      const hoy = new Date();
      const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 8, 1).toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from("pedidos")
        .select("id, numero_guia, cliente_id, monto_total, tipo_documento, created_at, rut_factura, numero_documento_emitido, documento_emitido_en, documento_emitido_url, factura_no_requerida")
        .eq("documento_inmediato", true)
        .gte("created_at", desde)
        .order("created_at", { ascending: true });
      if (error) throw error;
      setDocsInm((data || []).filter((p) => p.numero_guia).map((p) => ({
        ...p,
        dias: p.created_at ? Math.floor((Date.now() - new Date(p.created_at).getTime()) / 86400000) : 0,
      })));
    } catch (e) {
      setErrorFact(mensajeError(e, "No se pudieron cargar los documentos por emitir."));
    } finally {
      setCargandoBol(false);
    }
  }
  async function recargarDocumentos() {
    await Promise.all([facturasPend !== null || vista === "facturas" ? cargarFacturasPend() : null, cargarDocsInm()]);
  }
  // Guarda el N° de documento (y opcionalmente el PDF emitido) para todas las
  // guías indicadas de una sola vez — cubre el caso de un cliente que acumula
  // varios pedidos y recibe una sola factura consolidada. El archivo es opcional.
  async function guardarDocumentoEmitidoGrupo(guias, valor, archivo, ocArchivo) {
    const v = (valor || "").trim();
    if (!v || !guias.length) return;
    const clave = guias.join(",");
    setGuardandoFacturaGuia(clave);
    try {
      let url = null;
      if (archivo) {
        const ext = (archivo.name.split(".").pop() || "pdf").toLowerCase();
        const path = `${guias[0]}-${Date.now()}.${ext}`;
        const up = await supabase.storage
          .from("documentos-facturas")
          .upload(path, archivo, { upsert: false, contentType: archivo.type || "application/pdf" });
        if (up.error) throw up.error;
        url = path;
      }
      // OC del cliente (opcional): se adjunta al aviso de factura junto al documento.
      let ocUrl = null;
      if (ocArchivo) {
        const pathOc = `OC-${guias[0]}-${Date.now()}.pdf`;
        const upOc = await supabase.storage
          .from("documentos-facturas")
          .upload(pathOc, ocArchivo, { upsert: false, contentType: ocArchivo.type || "application/pdf" });
        if (upOc.error) throw upOc.error;
        ocUrl = pathOc;
      }
      const patch = { numero_documento_emitido: v, documento_emitido_en: new Date().toISOString() };
      if (url) patch.documento_emitido_url = url;
      if (ocUrl) patch.oc_adjunto_url = ocUrl;
      const { error } = await supabase.from("pedidos").update(patch).in("numero_guia", guias);
      if (error) throw error;
      await recargarDocumentos();
      setFacturaInputs((prev) => { const n = { ...prev }; delete n[clave]; return n; });
      setFacturaArchivos((prev) => { const n = { ...prev }; delete n[clave]; return n; });
      setFacturaOcArchivos((prev) => { const n = { ...prev }; delete n[clave]; return n; });
    } catch (e) {
      setErrorFact(mensajeError(e, "No se pudo guardar el número de documento."));
    } finally {
      setGuardandoFacturaGuia(null);
    }
  }
  async function deshacerDocumentoEmitido(guia) {
    if (!window.confirm("¿Marcar este documento nuevamente como pendiente de emitir?")) return;
    setGuardandoFacturaGuia(guia);
    try {
      const { error } = await supabase
        .from("pedidos")
        .update({ numero_documento_emitido: null, documento_emitido_en: null, documento_emitido_url: null })
        .eq("numero_guia", guia);
      if (error) throw error;
      await recargarDocumentos();
    } catch (e) {
      setErrorFact(mensajeError(e, "No se pudo actualizar."));
    } finally {
      setGuardandoFacturaGuia(null);
    }
  }
  // "Emitir al cierre de mes": queda pendiente pero deja de contar como atrasada.
  async function marcarFacturaDiferidaGrupo(guias) {
    const clave = guias.join(",");
    setGuardandoFacturaGuia(clave);
    try {
      const { error } = await supabase.from("pedidos").update({ factura_diferida: true }).in("numero_guia", guias);
      if (error) throw error;
      await recargarDocumentos();
    } catch (e) {
      setErrorFact(mensajeError(e, "No se pudo actualizar."));
    } finally {
      setGuardandoFacturaGuia(null);
    }
  }
  async function deshacerFacturaDiferida(guia) {
    setGuardandoFacturaGuia(guia);
    try {
      const { error } = await supabase.from("pedidos").update({ factura_diferida: false }).eq("numero_guia", guia);
      if (error) throw error;
      await recargarDocumentos();
    } catch (e) {
      setErrorFact(mensajeError(e, "No se pudo actualizar."));
    } finally {
      setGuardandoFacturaGuia(null);
    }
  }
  async function marcarFacturaNoRequeridaGrupo(guias, doc = "factura") {
    if (!window.confirm(`¿Marcar ${guias.length} pedido(s) como "no requiere ${doc}"? Dejarán de contar como pendientes.`)) return;
    const clave = guias.join(",");
    setGuardandoFacturaGuia(clave);
    try {
      const { error } = await supabase.from("pedidos").update({ factura_no_requerida: true }).in("numero_guia", guias);
      if (error) throw error;
      await recargarDocumentos();
    } catch (e) {
      setErrorFact(mensajeError(e, "No se pudo actualizar."));
    } finally {
      setGuardandoFacturaGuia(null);
    }
  }
  async function deshacerFacturaNoRequerida(guia) {
    setGuardandoFacturaGuia(guia);
    try {
      const { error } = await supabase.from("pedidos").update({ factura_no_requerida: false }).eq("numero_guia", guia);
      if (error) throw error;
      await recargarDocumentos();
    } catch (e) {
      setErrorFact(mensajeError(e, "No se pudo actualizar."));
    } finally {
      setGuardandoFacturaGuia(null);
    }
  }
  async function verDocumentoEmitido(path) {
    try {
      const { data, error } = await supabase.storage.from("documentos-facturas").createSignedUrl(path, 60);
      if (error) throw error;
      window.open(data.signedUrl, "_blank");
    } catch (e) {
      alert("No se pudo abrir el documento: " + mensajeError(e, "error desconocido"));
    }
  }

  // ── Bidones pendientes de retiro (filtro server-side por bidon_pendiente>0) ──
  async function cargarBidonesPend() {
    setCargandoBid(true); setErrorBid("");
    try {
      const hoy = new Date();
      const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 8, 1).toISOString().slice(0, 10);
      const { data: peds, error: ePed } = await traerTodo(() => supabase
        .from("pedidos")
        .select("id, numero_guia, cliente_id, domicilio_id, bidones_retirados_en, bidones_proximo_pedido, bidones_retiro_guia")
        .gte("created_at", desde)
        .order("id", { ascending: true }));
      if (ePed) throw ePed;
      const pedPorGuia = {};
      const guias = [];
      (peds || []).forEach((p) => {
        if (!p.numero_guia) return;
        pedPorGuia[p.numero_guia] = p;
        guias.push(p.numero_guia);
      });
      // No necesitamos la columna "raw" (JSON completo) para bidones — el dato
      // vive en su propia columna, así que el fetch es mucho más liviano.
      let ents = [];
      {
        const lotes = [];
        for (let i = 0; i < guias.length; i += 200) lotes.push(guias.slice(i, i + 200));
        const resultados = await Promise.all(
          lotes.map((lote) => supabase.from("dt_entregas").select("guide, status, gestionado_en, chofer, bidon_pendiente").in("guide", lote))
        );
        resultados.forEach(({ data }) => { ents = ents.concat(data || []); });
      }
      const entPorGuia = {};
      ents.forEach((e) => {
        if (!e.guide) return;
        const prev = entPorGuia[e.guide];
        const t = e.gestionado_en ? new Date(e.gestionado_en).getTime() : 0;
        const tp = prev?.gestionado_en ? new Date(prev.gestionado_en).getTime() : -1;
        if (!prev || t >= tp) entPorGuia[e.guide] = e;
      });
      const lista = [];
      Object.values(entPorGuia).forEach((e) => {
        const cant = bidonesPendientesDT(e);
        if (!cant) return;
        const p = pedPorGuia[e.guide];
        if (!p) return;
        const gestionadoEn = e.gestionado_en ? new Date(e.gestionado_en) : null;
        const dias = gestionadoEn ? Math.floor((Date.now() - gestionadoEn.getTime()) / 86400000) : 0;
        lista.push({
          numero_guia: p.numero_guia,
          pedidoId: p.id,
          cliente_id: p.cliente_id,
          domicilio_id: p.domicilio_id,
          chofer: (e.chofer || "").trim() || "Sin chofer",
          cantidad: cant,
          gestionadoEn,
          dias,
          bidones_retirados_en: p.bidones_retirados_en || null,
          bidones_proximo_pedido: !!p.bidones_proximo_pedido,
          bidones_retiro_guia: p.bidones_retiro_guia || "",
        });
      });
      lista.sort((a, b) => b.dias - a.dias);
      setBidonesPend(lista);
    } catch (e) {
      setErrorBid(mensajeError(e, "No se pudieron cargar los bidones pendientes."));
      setBidonesPend(null);
    } finally {
      setCargandoBid(false);
    }
  }
  async function marcarBidonesProximoPedidoGrupo(guias, valor) {
    setGuardandoBidonGuia(guias.join(","));
    try {
      const { error } = await supabase.from("pedidos")
        .update({ bidones_proximo_pedido: valor, ...(valor ? {} : { bidones_retiro_guia: null }) })
        .in("numero_guia", guias);
      if (error) throw error;
      await cargarBidonesPend();
    } catch (e) {
      setErrorBid(mensajeError(e, "No se pudo actualizar."));
    } finally {
      setGuardandoBidonGuia(null);
    }
  }
  async function marcarBidonesRetiradosGrupo(guias, correlativo) {
    const c = (correlativo || "").trim();
    if (!c) { setErrorBid("Indica el pedido o correlativo usado para el retiro."); return; }
    setGuardandoBidonGuia(guias.join(","));
    try {
      const { error } = await supabase
        .from("pedidos")
        .update({ bidones_retirados_en: new Date().toISOString(), bidones_retiro_guia: c, bidones_proximo_pedido: false })
        .in("numero_guia", guias);
      if (error) throw error;
      await cargarBidonesPend();
      setBidonesCorrelativo((prev) => { const n = { ...prev }; guias.forEach((g) => delete n[g]); return n; });
    } catch (e) {
      setErrorBid(mensajeError(e, "No se pudo actualizar."));
    } finally {
      setGuardandoBidonGuia(null);
    }
  }
  async function deshacerBidonRetirado(guia) {
    if (!window.confirm("¿Marcar los bidones de este pedido nuevamente como pendientes de retiro?")) return;
    setGuardandoBidonGuia(guia);
    try {
      const { error } = await supabase.from("pedidos").update({ bidones_retirados_en: null, bidones_retiro_guia: null }).eq("numero_guia", guia);
      if (error) throw error;
      await cargarBidonesPend();
    } catch (e) {
      setErrorBid(mensajeError(e, "No se pudo actualizar."));
    } finally {
      setGuardandoBidonGuia(null);
    }
  }

  // ── Carga de rutas: lo que hay que cargar por fecha y chofer ─────────
  const [cargaRutas, setCargaRutas] = useState(null);   // { pedidos, items, entregas }
  const [cargandoCR, setCargandoCR] = useState(false);
  const [errorCR, setErrorCR] = useState("");
  const [compraEdit, setCompraEdit] = useState(null);   // { id, guia, proveedor, recarga_20, ... }
  const [guardandoCompra, setGuardandoCompra] = useState(false);
  async function cargarCargaRutas() {
    setCargandoCR(true);
    setErrorCR("");
    try {
      // Margen de 36 h hacia atrás y filtro fino por fecha local (Santiago) en el cliente.
      const desde = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
      const { data: peds, error: eP } = await supabase
        .from("pedidos")
        .select("id, numero_guia, cliente_id, domicilio_id, creado_por, fecha_min_entrega, dt_route_id, estado_sync, observacion, compra_proveedor, compra_recarga_20, compra_recarga_1012, compra_bidon_nuevo_20, compra_bidon_nuevo_12")
        .gte("fecha_min_entrega", desde)
        .neq("estado_sync", "anulado")
        .order("fecha_min_entrega", { ascending: true });
      if (eP) throw eP;
      const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
      const vig = (peds || []).filter((p) => p.fecha_min_entrega
        && new Date(p.fecha_min_entrega).toLocaleDateString("en-CA", { timeZone: "America/Santiago" }) >= hoy);
      const ids = vig.map((p) => p.id);
      const guias = vig.map((p) => p.numero_guia).filter(Boolean);
      const [rI, rE] = await Promise.all([
        ids.length ? supabase.from("pedido_items").select("pedido_id, producto_id, nombre, codigo, cantidad").in("pedido_id", ids) : { data: [] },
        guias.length ? supabase.from("dt_entregas").select("guide, status, gestionado_en, substatus").in("guide", guias) : { data: [] },
      ]);
      if (rI.error) throw rI.error;
      if (rE.error) throw rE.error;
      // Compras de agua del menú Compras (desde hoy): se suman al resumen como "a comprar" de quien compra.
      const pseudo = [], pseudoItems = [];
      try {
        const { data: cs } = await supabase.from("compras").select("id, numero, fecha, comprador, proveedor_nombre").eq("anulada", false).gte("fecha", hoy);
        const ids = (cs || []).map((c) => c.id);
        const { data: its } = ids.length ? await supabase.from("compra_items").select("compra_id, codigo, cantidad").in("compra_id", ids) : { data: [] };
        (cs || []).forEach((c) => {
          const cant = { recarga_20: 0, recarga_1012: 0, bidon_nuevo_20: 0, bidon_nuevo_12: 0 };
          (its || []).filter((it) => it.compra_id === c.id && cant[it.codigo] !== undefined).forEach((it) => { cant[it.codigo] += Number(it.cantidad) || 0; });
          if (!CAMPOS_PRECIO_PROV.some(({ k }) => cant[k] > 0)) return;
          const id = "compra-" + c.id;
          pseudo.push({
            id, numero_guia: c.numero, cliente_id: null, domicilio_id: null, creado_por: c.comprador || "",
            fecha_min_entrega: c.fecha + "T12:00:00-03:00", dt_route_id: null, estado_sync: "app", observacion: null,
            compra_proveedor: c.proveedor_nombre, compra_recarga_20: cant.recarga_20, compra_recarga_1012: cant.recarga_1012,
            compra_bidon_nuevo_20: cant.bidon_nuevo_20, compra_bidon_nuevo_12: cant.bidon_nuevo_12, _compraApp: true,
          });
          pseudoItems.push({ pedido_id: id, producto_id: null, nombre: "Compra", codigo: "CP1", cantidad: 1 });
        });
      } catch { /* sin compras de la app */ }
      setCargaRutas({ pedidos: [...vig, ...pseudo], items: [...(rI.data || []), ...pseudoItems], entregas: rE.data || [] });
    } catch (e) {
      setErrorCR(mensajeError(e, "No se pudo cargar el resumen de rutas."));
    } finally {
      setCargandoCR(false);
    }
  }
  async function guardarCompraEdit() {
    if (!compraEdit) return;
    if (compraTieneCantidades(compraEdit) && !String(compraEdit.proveedor || "").trim()) {
      setErrorCR("Indica el proveedor de la compra " + compraEdit.guia + ".");
      return;
    }
    setGuardandoCompra(true);
    setErrorCR("");
    try {
      const upd = {
        compra_proveedor: String(compraEdit.proveedor || "").trim() || null,
        compra_recarga_20: Number(compraEdit.recarga_20) || 0,
        compra_recarga_1012: Number(compraEdit.recarga_1012) || 0,
        compra_bidon_nuevo_20: Number(compraEdit.bidon_nuevo_20) || 0,
        compra_bidon_nuevo_12: Number(compraEdit.bidon_nuevo_12) || 0,
      };
      const { error } = await supabase.from("pedidos").update(upd).eq("id", compraEdit.id);
      if (error) throw error;
      setCargaRutas((prev) => prev ? { ...prev, pedidos: prev.pedidos.map((p) => p.id === compraEdit.id ? { ...p, ...upd } : p) } : prev);
      setCompraEdit(null);
    } catch (e) {
      setErrorCR(mensajeError(e, "No se pudo guardar la compra."));
    } finally {
      setGuardandoCompra(false);
    }
  }

  useEffect(() => {
    // Cada módulo carga sus datos solo la primera vez que se visita en la sesión.
    // Volver a entrar (Facturas → Bidones → Facturas) NO vuelve a consultar la
    // base de datos: se usa el botón "↻ Actualizar" cuando quieras datos frescos.
    if ((rol === "admin" || rol === "operador" || puedeFine) && vista === "deudasprov" && session && deudasProv === null) cargarDeudasProv();
    if (puedeFine && vista === "deudasprov" && session && fineDesp === null) cargarFine();
    if ((rol === "admin" || rol === "operador") && (vista === "deudasprov" || vista === "compras") && session && cajaHoy === null && !cargandoCajaHoy) cargarCajaHoy();
    if ((rol === "admin" || rol === "operador") && vista === "cotizaciones" && session && !cotizCargado) cargarCotizaciones();
    if ((rol === "admin" || rol === "operador") && vista === "facturas" && session && facturasPend === null) cargarFacturasPend();
    // Si llegó una factura inmediata nueva desde la última carga, refrescamos Facturas al entrar.
    if ((rol === "admin" || rol === "operador") && vista === "facturas" && session && facturasPend && docsInm
        && docsInm.some((d) => d.tipo_documento === "factura" && !d.numero_documento_emitido && !d.factura_no_requerida && !facturasPend.some((f) => f.numero_guia === d.numero_guia))) cargarFacturasPend();
    if ((rol === "admin" || rol === "operador") && vista === "bidones" && session && bidonesPend === null) cargarBidonesPend();
    // Carga de rutas: siempre fresca al entrar (cambia durante el día).
    if ((rol === "admin" || rol === "operador") && vista === "carga" && session && !cargandoCR) cargarCargaRutas();
    if ((rol === "admin" || rol === "operador") && (vista === "boletas" || vista === "inicio") && session && docsInm === null) cargarDocsInm();
    // KPIs de Inicio: precargamos ambos conteos aunque el usuario no visite las pantallas.
    if ((rol === "admin" || rol === "operador") && vista === "inicio" && session && facturasPend === null) cargarFacturasPend();
    if ((rol === "admin" || rol === "operador") && vista === "inicio" && session && bidonesPend === null) cargarBidonesPend();
    // Pedidos SumUp: se precargan al entrar para mostrar el contador en el menú.
    if ((rol === "admin" || rol === "operador") && session && sumupPre === null && !cargandoSumup) cargarSumup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rol, vista, session, puedeFine]);

  // Pedidos SumUp: refresco liviano cada 2 minutos (entran solos desde el correo de info@).
  useEffect(() => {
    if (!session || !(rol === "admin" || rol === "operador")) return;
    const t = setInterval(() => { cargarSumup(); }, 120000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, rol]);

  // ── Pedidos SumUp ──────────────────────────────────────────
  async function cargarSumup() {
    setCargandoSumup(true); setErrorSumup("");
    try {
      const { data, error } = await supabase
        .from("sumup_prepedidos")
        .select("id, sumup_numero, sumup_url, fecha_pedido, cliente_nombre, cliente_email, cliente_telefono, direccion, comuna, forma_pago, metodo_envio, pagado, items_sumup, items_aquatrisq, requiere_revision_items, subtotal, envio, total, monto_pedido, cliente_id, domicilio_id, match_metodo, alerta_cliente, estado, pedido_id, chofer, fecha_entrega, validado_por, validado_at, motivo_rechazo")
        .order("sumup_numero", { ascending: false })
        .limit(60);
      if (error) throw error;
      const pedIds = (data || []).map((p) => p.pedido_id).filter(Boolean);
      let guias = {};
      if (pedIds.length) {
        const { data: ps } = await supabase.from("pedidos").select("id, numero_guia, estado_sync").in("id", pedIds);
        (ps || []).forEach((p) => { guias[p.id] = p; });
      }
      setSumupPre((data || []).map((p) => ({ ...p, pedido: p.pedido_id ? guias[p.pedido_id] || null : null })));
    } catch (e) {
      setErrorSumup(mensajeError(e, "No se pudieron cargar los pedidos SumUp."));
    } finally {
      setCargandoSumup(false);
    }
  }

  const ymdLocal = (d) => {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  function sumupFormBase(pp) {
    return {
      chofer: "",
      dia: "manana",            // hoy | manana | otra
      fecha: "",
      desde: "09:00",
      hasta: "17:00",
      clienteId: pp.cliente_id || "",
      domicilioId: pp.domicilio_id || "",
      buscar: "",
      items: (pp.items_aquatrisq || []).map((i) => ({
        codigo: i.codigo || "", cantidad: Number(i.cantidad) || 1, precio_unit: Number(i.precio_unit) || 0, origen: i.origen || i.nombre,
      })),
      rechazando: false,
      motivo: "",
    };
  }
  const sumupForm = (pp) => sumupEdit[pp.id] || sumupFormBase(pp);
  const setSumupForm = (pp, patch) =>
    setSumupEdit((prev) => ({ ...prev, [pp.id]: { ...(prev[pp.id] || sumupFormBase(pp)), ...patch } }));
  function sumupFechaEntrega(f) {
    const d = new Date();
    if (f.dia === "manana") d.setDate(d.getDate() + 1);
    return f.dia === "otra" ? f.fecha : ymdLocal(d);
  }

  async function aceptarSumup(pp) {
    const f = sumupForm(pp);
    const fecha = sumupFechaEntrega(f);
    if (!f.chofer) { setSumupMsg({ ok: false, msg: `SumUp #${pp.sumup_numero}: elige el chofer.` }); return; }
    if (!fecha) { setSumupMsg({ ok: false, msg: `SumUp #${pp.sumup_numero}: elige la fecha de entrega.` }); return; }
    if (!f.clienteId) { setSumupMsg({ ok: false, msg: `SumUp #${pp.sumup_numero}: asocia el cliente.` }); return; }
    if (!f.items.length || f.items.some((i) => !i.codigo || !(Number(i.cantidad) > 0))) {
      setSumupMsg({ ok: false, msg: `SumUp #${pp.sumup_numero}: revisa los productos (todos deben tener producto y cantidad).` });
      return;
    }
    setSumupProc(pp.id); setSumupMsg(null);
    try {
      const { data, error } = await supabase.rpc("sumup_aceptar_prepedido", {
        p_id: pp.id,
        p_chofer: f.chofer,
        p_fecha_min: new Date(`${fecha}T${f.desde}`).toISOString(),
        p_fecha_max: new Date(`${fecha}T${f.hasta}`).toISOString(),
        p_cliente_id: f.clienteId || null,
        p_domicilio_id: f.domicilioId || null,
        p_items: f.items.map((i) => ({ codigo: i.codigo, cantidad: Number(i.cantidad), precio_unit: Number(i.precio_unit) || 0, nombre: i.origen })),
      });
      if (error) throw error;
      const pedido = data?.pedido;
      const lineas = data?.items || [];
      // Envío a DispatchTrack vía el puente (igual que un pedido nuevo; best-effort).
      let enviado = false;
      try {
        const r = await fetch(`${PUENTE_URL}/api/dispatches`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pedido, items: lineas }),
        });
        if (r.ok) {
          const out = await r.json();
          await supabase.from("pedidos").update({
            estado_sync: "enviado_dt",
            dt_dispatch_id: out?.dispatchtrack?.dispatch_id || null,
            enviado_at: new Date().toISOString(),
          }).eq("id", pedido.id);
          enviado = true;
        }
      } catch { /* queda pendiente de envío, igual que un pedido normal */ }
      setSumupMsg({
        ok: true,
        msg: `SumUp #${pp.sumup_numero} → pedido ${pedido?.numero_guia} creado (${f.chofer}, ${fecha.split("-").reverse().join("-")}). ${enviado ? "Enviado a DispatchTrack." : "Envío a DispatchTrack pendiente."}${data?.email_actualizado ? " Correo del cliente actualizado." : ""}`,
      });
      // Refleja en memoria el correo nuevo del cliente (la base ya quedó actualizada).
      if (data?.email_actualizado && pp.cliente_email) {
        const nuevo = pp.cliente_email.trim().toLowerCase();
        setClientes((prev) => prev.map((c) => (c.id === f.clienteId ? { ...c, email: nuevo, email_status: "ok" } : c)));
      }
      setSumupEdit((prev) => { const n = { ...prev }; delete n[pp.id]; return n; });
      await cargarSumup();
    } catch (e) {
      setSumupMsg({ ok: false, msg: `SumUp #${pp.sumup_numero}: ` + mensajeError(e, "no se pudo aceptar.") });
    } finally {
      setSumupProc(null);
    }
  }

  async function rechazarSumup(pp) {
    const f = sumupForm(pp);
    setSumupProc(pp.id); setSumupMsg(null);
    try {
      const { error } = await supabase.rpc("sumup_rechazar_prepedido", { p_id: pp.id, p_motivo: f.motivo || "" });
      if (error) throw error;
      setSumupMsg({ ok: true, msg: `SumUp #${pp.sumup_numero} marcado como rechazado.` });
      await cargarSumup();
    } catch (e) {
      setSumupMsg({ ok: false, msg: `SumUp #${pp.sumup_numero}: ` + mensajeError(e, "no se pudo rechazar.") });
    } finally {
      setSumupProc(null);
    }
  }

  // Alerta de documentos inmediatos: refresco liviano cada 2 minutos.
  useEffect(() => {
    if (!session || !(rol === "admin" || rol === "operador")) return;
    const t = setInterval(() => { cargarDocsInm(); }, 120000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, rol]);

  // Registrar pago de una deuda con respaldo bancario (foto → Storage privado).
  async function confirmarPago() {
    if (!pagoModal) return;
    if (!pagoFoto) { setErrorPago("Adjunta la foto del respaldo bancario."); return; }
    setSubiendoPago(true); setErrorPago("");
    try {
      const gN = normGuia(pagoModal.numero_guia);
      const ext = (pagoFoto.name.split(".").pop() || "jpg").toLowerCase();
      const path = `${pagoModal.mes}/${gN}-${Date.now()}.${ext}`;
      const up = await supabase.storage
        .from("respaldos-pago-proveedor")
        .upload(path, pagoFoto, { upsert: false, contentType: pagoFoto.type || "image/jpeg" });
      if (up.error) throw up.error;
      const ins = await supabase.from("pagos_proveedor").upsert({
        numero_guia: pagoModal.numero_guia,
        proveedor: pagoModal.proveedor,
        chofer: pagoModal.chofer,
        monto: pagoModal.monto,
        abonado: pagoModal.monto,
        mes: pagoModal.mes,
        origen: "dispatchtrack",
        pagado: true,
        fecha_pago: new Date().toISOString(),
        pagado_por: perfilNombre || null,
        respaldo_path: path,
      }, { onConflict: "numero_guia" });
      if (ins.error) throw ins.error;
      setPagoModal(null); setPagoFoto(null);
      await cargarDeudasProv();
    } catch (e) {
      setErrorPago(mensajeError(e, "No se pudo registrar el pago."));
    } finally {
      setSubiendoPago(false);
    }
  }

  // Marca varias deudas a proveedor como pagadas de una vez, sin exigir
  // respaldo (solo admin — para cierres masivos ya conciliados por otra vía).
  async function marcarPagadasMasivo(items) {
    if (!items.length) return;
    if (!window.confirm(`¿Marcar ${items.length} pago(s) a proveedor como pagados, sin respaldo adjunto, por un total de ${CLP(items.reduce((s, d) => s + (d.saldo ?? d.monto), 0))}?`)) return;
    setGuardandoPagoMasivo(true); setErrorDeudas("");
    try {
      for (const d of items) {
        const { error } = await supabase.from("pagos_proveedor").upsert({
          numero_guia: d.numero_guia,
          proveedor: d.proveedor,
          chofer: d.chofer,
          monto: d.monto,
          abonado: d.monto,
          mes: d.mes,
          origen: "dispatchtrack",
          pagado: true,
          fecha_pago: new Date().toISOString(),
          pagado_por: perfilNombre || null,
        }, { onConflict: "numero_guia" });
        if (error) throw error;
      }
      setSeleccionPago({});
      await cargarDeudasProv();
    } catch (e) {
      setErrorDeudas(mensajeError(e, "No se pudo completar la marca masiva."));
    } finally {
      setGuardandoPagoMasivo(false);
    }
  }

  // Abrir el respaldo bancario (bucket privado → URL firmada temporal).
  async function verRespaldo(path) {
    try {
      const { data, error } = await supabase.storage
        .from("respaldos-pago-proveedor").createSignedUrl(path, 60);
      if (error) throw error;
      window.open(data.signedUrl, "_blank");
    } catch (e) {
      alert("No se pudo abrir el respaldo: " + mensajeError(e, "error desconocido"));
    }
  }

  // ── Abonos parciales (cobro a cliente + deuda proveedor) ──
  // Abre el modal de abono y carga el historial del ítem.
  async function abrirAbono(tipo, data) {
    setAbonoModal({ tipo, ...data });
    setAbonoMonto("");
    setAbonoFecha(hoyCL());
    setErrorAbono("");
    setAbonoHist([]);
    try {
      const tabla = tipo === "cobro" ? "abonos_cobro" : "abonos_proveedor";
      const { data: hs } = await supabase
        .from(tabla).select("*").eq("numero_guia", data.numero_guia)
        .order("fecha", { ascending: false });
      setAbonoHist(hs || []);
    } catch { /* tabla aún no creada */ }
  }

  // Registra un abono. Cuando el saldo llega a 0, marca cobrado/pagado.
  async function confirmarAbono() {
    if (!abonoModal) return;
    const monto = Math.round(Number(abonoMonto) || 0);
    if (monto <= 0) { setErrorAbono("Ingresa un monto mayor a 0."); return; }
    if (monto > abonoModal.saldo) { setErrorAbono(`El abono supera el saldo (${CLP(abonoModal.saldo)}).`); return; }
    const fechaReal = abonoFecha || hoyCL();
    if (fechaReal > hoyCL()) { setErrorAbono("La fecha del pago no puede ser futura."); return; }
    setGuardandoAbono(true); setErrorAbono("");
    try {
      if (abonoModal.tipo === "cobro") {
        const ins = await supabase.from("abonos_cobro").insert({
          numero_guia: abonoModal.numero_guia,
          monto,
          fecha_pago: fechaReal,
          registrado_por: perfilNombre || null,
        });
        if (ins.error) throw ins.error;
        const nuevoAbonado = (Number(abonoModal.cobro_abonado) || 0) + monto;
        const total = Number(abonoModal.monto_total) || 0;
        const completo = total > 0 && nuevoAbonado >= total;
        const patch = {
          cobro_abonado: nuevoAbonado,
          cobro_at: new Date().toISOString(),
          cobro_por: perfilNombre || null,
          // El pago se completa en la fecha real del último abono.
          ...(completo ? { cobro_cobrado: true, cobro_fecha_pago: fechaReal } : {}),
        };
        const { error } = await supabase.from("pedidos").update(patch).eq("id", abonoModal.pedidoId);
        if (error) throw error;
        actualizarCobranzaLocal(abonoModal.pedidoId, patch);
        setOkCob(`${abonoModal.numero_guia || ""}: abono de ${CLP(monto)} registrado.${completo ? " Saldo saldado → marcado Cobrado." : ` Saldo: ${CLP(total - nuevoAbonado)}.`}`);
      } else {
        const ins = await supabase.from("abonos_proveedor").insert({
          numero_guia: abonoModal.numero_guia,
          mes: abonoModal.mes,
          monto,
          registrado_por: perfilNombre || null,
        });
        if (ins.error) throw ins.error;
        const nuevoAbonado = (Number(abonoModal.abonado) || 0) + monto;
        const total = Number(abonoModal.monto) || 0;
        const completo = total > 0 && nuevoAbonado >= total;
        const up = await supabase.from("pagos_proveedor").upsert({
          numero_guia: abonoModal.numero_guia,
          proveedor: abonoModal.proveedor,
          chofer: abonoModal.chofer,
          monto: total,
          mes: abonoModal.mes,
          origen: "abono",
          abonado: nuevoAbonado,
          pagado: completo,
          ...(completo ? { fecha_pago: new Date().toISOString(), pagado_por: perfilNombre || null } : {}),
        }, { onConflict: "numero_guia" });
        if (up.error) throw up.error;
        await cargarDeudasProv();
      }
      setAbonoModal(null); setAbonoMonto("");
    } catch (e) {
      setErrorAbono(mensajeError(e, "No se pudo registrar el abono."));
    } finally {
      setGuardandoAbono(false);
    }
  }


  // ── Bloque 4: cargar datos del mantenedor según sub-pestaña ─
  useEffect(() => {
    if (vista !== "mantenedor" || !session) return;
    if (mantTab === "productos" && rol === "admin") cargarProductosAll();
    if (mantTab === "perfiles" && rol === "admin") cargarPerfiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista, mantTab, rol, session]);

  // El operador no tiene mantenedores de productos ni perfiles.
  useEffect(() => {
    if (rol !== "admin" && (mantTab === "productos" || mantTab === "perfiles")) setMantTab("clientes");
  }, [rol, mantTab]);

  // ── Sesión: detectar login, cargar rol del perfil ──────────
  useEffect(() => {
    if (!credsListas) { setAuthReady(true); return; }
    let activo = true;
    async function cargarPerfil(sess, esLoginNuevo) {
      if (!sess) { setRol(null); setPerfilNombre(""); setDistChofer(""); setDistIdentDt(""); setAccesoFine(false); return; }
      const { data } = await supabase
        .from("perfiles")
        .select("rol, nombre, activo, chofer_nombre, identificador_dt, acceso_fine")
        .eq("id", sess.user.id)
        .maybeSingle();
      if (!activo) return;
      if (data && data.activo) {
        setRol(data.rol);
        setPerfilNombre(data.nombre || sess.user.email);
        setDistChofer(data.chofer_nombre || "");
        setDistIdentDt(data.identificador_dt || "");
        setAccesoFine(!!data.acceso_fine);
        // Solo volvemos a "inicio" en un login nuevo, no en cada revalidación
        // de token que Supabase dispara al recuperar el foco de la pestaña
        // (por ejemplo al volver del SII u otra ventana).
        if (esLoginNuevo) setVista("inicio");
      } else {
        setRol(null);
      }
    }
    supabase.auth.getSession().then(({ data }) => {
      if (!activo) return;
      setSession(data.session);
      // Sesión ya guardada (recarga de página, volver a la app): se mantiene la vista donde estabas.
      cargarPerfil(data.session, false).finally(() => activo && setAuthReady(true));
    });
    // Supabase vuelve a emitir SIGNED_IN al recuperar el foco de la pestaña (al volver de otra app):
    // solo es un login nuevo si antes no había sesión o cambió el usuario. Así no se pierde la pantalla.
    let usuarioPrevio = null;
    supabase.auth.getSession().then(({ data }) => { usuarioPrevio = data.session?.user?.id || null; });
    const { data: sub } = supabase.auth.onAuthStateChange((evento, sess) => {
      const uid = sess?.user?.id || null;
      const esNuevo = evento === "SIGNED_IN" && uid !== usuarioPrevio;
      usuarioPrevio = uid;
      setSession((prev) => (prev?.user?.id === uid && prev?.access_token === sess?.access_token ? prev : sess));
      if (evento === "TOKEN_REFRESHED" || (evento === "SIGNED_IN" && !esNuevo)) return; // mismo usuario: nada que recargar
      cargarPerfil(sess, esNuevo);
    });
    return () => { activo = false; sub.subscription.unsubscribe(); };
  }, [credsListas]);

  async function iniciarSesion() {
    setLoginError("");
    setLogueando(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPass,
      });
      if (error) setLoginError("Email o contraseña incorrectos.");
      else setLoginPass("");
    } catch (e) {
      setLoginError(mensajeError(e, "No se pudo iniciar sesión."));
    } finally {
      setLogueando(false);
    }
  }

  async function cerrarSesion() {
    await supabase.auth.signOut();
    setRol(null);
    setPerfilNombre("");
    setVista("inicio");
  }

  // El perfil gerencial no opera pedidos ni mantiene clientes.
  useEffect(() => {
    if (rol === "gerencial" && (vista === "nuevo" || vista === "mantenedor" || vista === "cobranzas" || vista === "cotizaciones" || vista === "facturas" || vista === "boletas" || vista === "bidones" || vista === "carga")) {
      setVista("inicio");
    }
    // El distribuidor solo crea pedidos: nada de mantenedores ni cobranzas.
    if (rol === "distribuidor" && (vista === "mantenedor" || vista === "cobranzas" || vista === "deudasprov" || vista === "cotizaciones" || vista === "facturas" || vista === "boletas" || vista === "bidones" || vista === "carga")) {
      setVista("inicio");
    }
  }, [rol, vista]);

  // Recordar la vista actual para que un refresco de página (F5) te deje donde
  // estabas, en vez de volver siempre a Inicio. No persistimos vistas
  // transitorias como "confirmacion" (pantalla de éxito tras un pedido nuevo).
  useEffect(() => {
    if (!VISTAS_PERSISTIBLES.includes(vista)) return;
    try { sessionStorage.setItem("aq_vista", vista); } catch { /* noop */ }
  }, [vista]);

  // ── Diseño nuevo "logo en órbita" (perfil admin; se puede volver al clásico) ──
  const [layout, setLayout] = useState(() => { try { return localStorage.getItem("aq_layout") || "orbital"; } catch { return "orbital"; } });
  const esOrbital = rol === "admin" && layout === "orbital";
  useEffect(() => { try { localStorage.setItem("aq_layout", layout); } catch { /* noop */ } }, [layout]);
  const llegoHub = useRef(false);
  useEffect(() => {
    if (!esOrbital) { if (vista === "hub") setVista("inicio"); return; }
    if (!llegoHub.current && vista === "inicio") { llegoHub.current = true; setVista("hub"); }
    else llegoHub.current = true;
  }, [esOrbital, vista]);
  const TITULOS_VISTA = { inicio: "Panel", nuevo: "Nuevo pedido", pedidos: "Pedidos", carga: "Carga de rutas", mantenedor: "Mantenedores",
    cobranzas: "Cobranzas", compras: "Compras", deudasprov: "Pagos proveedor", cotizaciones: "Cotizaciones", facturas: "Facturas",
    boletas: "Boletas", sumup: "SumUp", bidones: "Bidones", confirmacion: "Pedido ingresado" };
  // Meta del mes para el nivel de agua del logo (mismo cálculo que "Meta del año": mejor mes anterior).
  const [metaHub, setMetaHub] = useState(null);
  useEffect(() => {
    if (!esOrbital || vista !== "hub" || !session) return;
    let vivo = true;
    (async () => {
      try {
        const ahora = new Date();
        const ini = new Date(ahora.getFullYear(), ahora.getMonth() - 5, 1).toISOString();
        const { data } = await traerTodo(() => supabase.from("pedidos").select("created_at, monto_total").gte("created_at", ini).order("id", { ascending: true }));
        const meses = {};
        (data || []).forEach((p) => { const k = (p.created_at || "").slice(0, 7); meses[k] = (meses[k] || 0) + (Number(p.monto_total) || 0); });
        const kAct = ahora.toISOString().slice(0, 7);
        const previos = Object.entries(meses).filter(([k]) => k !== kAct);
        const mejor = previos.reduce((mx, e) => (e[1] > mx[1] ? e : mx), ["", 0]);
        const lab = mejor[0] ? new Date(mejor[0] + "-15").toLocaleDateString("es-CL", { month: "short" }) : "";
        if (vivo) setMetaHub({ actual: meses[kAct] || 0, meta: mejor[1], label: lab.charAt(0).toUpperCase() + lab.slice(1).replace(".", "") });
      } catch { /* sin meta: el agua queda a media altura */ }
    })();
    // Cobranzas se enciende en la órbita cuando hay deudas: se carga una vez por sesión.
    if (cobranzas === null && !cargandoCob) cargarCobranzas();
    return () => { vivo = false; };
  }, [esOrbital, vista, session]);
  function irDesdeHub(v) {
    if (v === "cobranzas") { abrirCobranzas(); return; }
    if (v === "cotizaciones") setCotizEdit(null);
    setVista(v);
  }

  // ── Borrador del pedido en curso ──────────────────────────
  // Si el navegador recarga la página al cambiar de app (iPhone lo hace seguido), el pedido
  // que se estaba tomando se recupera: cliente, domicilio, productos, chofer, fechas, etc.
  const BORRADOR_KEY = "aq_borrador_pedido";
  const borradorRestaurado = useRef(false);
  useEffect(() => {
    if (!borradorRestaurado.current) return;
    try {
      if (!cliente && items.length === 0) { localStorage.removeItem(BORRADOR_KEY); return; }
      localStorage.setItem(BORRADOR_KEY, JSON.stringify({
        ts: Date.now(), clienteId: cliente?.id || null, domicilioId, items, descuentos, tipoDocumento, documentoInmediato,
        tipoPago, rutFactura, marca, fechaMin, fechaMax, observacion, creadoPor, nroDte, esFine, esFineMini, consumePlan,
      }));
    } catch { /* sin almacenamiento */ }
  }, [cliente, domicilioId, items, descuentos, tipoDocumento, documentoInmediato, tipoPago, rutFactura, marca, fechaMin, fechaMax, observacion, creadoPor, nroDte, esFine, esFineMini, consumePlan]);
  useEffect(() => {
    if (borradorRestaurado.current || !session || !rol || clientes.length === 0) return;
    borradorRestaurado.current = true;
    let b = null;
    try { b = JSON.parse(localStorage.getItem(BORRADOR_KEY) || "null"); } catch { b = null; }
    if (!b || Date.now() - (b.ts || 0) > 12 * 3600000) { try { localStorage.removeItem(BORRADOR_KEY); } catch { /* noop */ } return; }
    (async () => {
      const c = b.clienteId ? clientes.find((x) => x.id === b.clienteId) : null;
      if (c) await elegirCliente(c, b.domicilioId);
      if (Array.isArray(b.items)) setItems(b.items);
      if (Array.isArray(b.descuentos)) setDescuentos(b.descuentos);
      if (b.tipoDocumento) setTipoDocumento(b.tipoDocumento);
      setDocumentoInmediato(!!b.documentoInmediato);
      if (b.tipoPago) setTipoPago(b.tipoPago);
      if (b.rutFactura != null) setRutFactura(b.rutFactura);
      if (b.marca) setMarca(b.marca);
      if (b.fechaMin) setFechaMin(b.fechaMin);
      if (b.fechaMax) setFechaMax(b.fechaMax);
      if (b.observacion != null) setObservacion(b.observacion);
      if (b.creadoPor != null) setCreadoPor(b.creadoPor);
      if (b.nroDte != null) setNroDte(b.nroDte);
      setEsFine(!!b.esFine); setEsFineMini(!!b.esFineMini); setConsumePlan(!!b.consumePlan);
    })();
  }, [session, rol, clientes]);

  // Mantener emailNuevo sincronizado con el cliente elegido
  useEffect(() => {
    setEmailNuevo(cliente?.email || "");
  }, [cliente]);

  // Guardar email que el operador agrega a un cliente sin correo
  async function guardarEmailCliente() {
    if (!cliente) return;
    const e = emailNuevo.trim();
    if (!emailValido(e)) return;
    setGuardandoEmail(true);
    try {
      const { error } = await supabase
        .from("clientes")
        .update({ email: e, email_status: "ok", email_original: cliente.email_original || null })
        .eq("id", cliente.id);
      if (error) throw error;
      const actualizado = { ...cliente, email: e, email_status: "ok" };
      setCliente(actualizado);
      setClientes((prev) => prev.map((c) => (c.id === cliente.id ? actualizado : c)));
    } catch (err) {
      setResultado({ ok: false, msg: "No se pudo guardar el email: " + (err.message || err) });
    } finally {
      setGuardandoEmail(false);
    }
  }

  // ── Mantenedor de bloqueo ──────────────────────────────────
  // Busca igual que el formulario: por cliente (nombre/RUT/código) y por
  // domicilio (identificador_dt como 0004-1, o dirección), resolviendo al cliente dueño.
  const resultadosMant = useMemo(() => {
    const q = buscarMant.trim().toLowerCase();
    if (!q) return [];
    const porCliente = clientes
      .filter(
        (c) =>
          (c.nombre || "").toLowerCase().includes(q) ||
          (c.rut || "").toLowerCase().includes(q) ||
          (c.codigo_cliente || "").toLowerCase().includes(q)
      )
      .map((c) => ({ cliente: c, dom: null }));

    const porDomicilio = todosDomicilios
      .filter(
        (d) =>
          (d.identificador_dt || "").toLowerCase().includes(q) ||
          (d.direccion || "").toLowerCase().includes(q) ||
          (d.etiqueta || "").toLowerCase().includes(q)
      )
      .map((d) => ({ cliente: clientes.find((c) => c.id === d.cliente_id), dom: d }))
      .filter((r) => r.cliente);

    const vistos = new Set();
    return [...porDomicilio, ...porCliente]
      .filter((r) => {
        const k = r.cliente.id + "|" + (r.dom?.id || "");
        if (vistos.has(k)) return false;
        vistos.add(k);
        return true;
      })
      .slice(0, 8);
  }, [buscarMant, clientes, todosDomicilios]);

  function elegirMant(r) {
    setClienteMant(r.cliente);
    setDomMant(r.dom || null);
    setBuscarMant("");
    setBloqMant(!!r.cliente.bloqueado);
    setMotivoMant(r.cliente.motivo_bloqueo || "");
    setOkMant("");
  }

  async function guardarBloqueo() {
    if (!clienteMant) return;
    if (clienteMant.lista_negra && !bloqMant) {
      setOkMant("Error: el cliente está en la lista negra (incobrable). Para desbloquearlo primero hay que sacarlo de la lista negra en Cobranzas.");
      return;
    }
    setGuardandoMant(true);
    setOkMant("");
    try {
      const patch = {
        bloqueado: bloqMant,
        motivo_bloqueo: bloqMant ? motivoMant.trim() || "Bloqueado (sin motivo)" : null,
        bloqueado_por: bloqMant ? operadorMant.trim() || null : null,
        bloqueado_at: bloqMant ? new Date().toISOString() : null,
      };
      const { error } = await supabase.from("clientes").update(patch).eq("id", clienteMant.id);
      if (error) throw error;
      const actualizado = { ...clienteMant, ...patch };
      setClienteMant(actualizado);
      setClientes((prev) => prev.map((c) => (c.id === clienteMant.id ? actualizado : c)));
      if (cliente && cliente.id === clienteMant.id) setCliente(actualizado);
      setOkMant(bloqMant ? "Cliente bloqueado." : "Cliente desbloqueado.");
    } catch (err) {
      setOkMant("Error: " + (err.message || err));
    } finally {
      setGuardandoMant(false);
    }
  }

  // ── Bloque 4: recargar el catálogo activo (Nuevo pedido) ───
  // Tras pausar/activar/editar productos refrescamos lo que ve Nuevo pedido.
  async function recargarProductosActivos() {
    const { data } = await supabase.from("productos").select("*").eq("activo", true).order("nombre");
    setProductos(data || []);
  }

  // ── Mantenedor de clientes: alta / edición ─────────────────
  // Código de cliente correlativo: NNNN-1 (el "-1" es fijo). Arranca en 2212-1.
  function siguienteCodigoCliente() {
    let max = 2211; // de modo que el primero generado sea 2212
    clientes.forEach((c) => {
      const m = String(c.codigo_cliente || "").match(/^0*(\d+)/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (Number.isFinite(n) && n > max) max = n;
      }
    });
    return String(max + 1) + "-1";
  }

  // ── Cotizaciones ─────────────────────────────────────────────
  async function cargarCotizaciones() {
    setCargandoCotiz(true);
    setErrorCotiz("");
    try {
      const { data, error } = await supabase
        .from("cotizaciones")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      setCotizaciones(data || []);
      setCotizCargado(true);
    } catch (e) {
      setErrorCotiz(mensajeError(e, "No se pudieron cargar las cotizaciones."));
    } finally {
      setCargandoCotiz(false);
    }
  }

  function fechaHoyISO() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function sumarDias(iso, dias) {
    const d = new Date(iso + "T00:00:00");
    d.setDate(d.getDate() + dias);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function nuevaCotizacion() {
    setOkCotiz("");
    setCotizClienteTipo("existente");
    setBuscarCotizCliente("");
    setItemsCotiz([]);
    setCotizEdit({
      _nuevo: true,
      cliente_id: null,
      cliente_nombre: "",
      es_potencial: false,
      rut_empresa: "",
      razon_social: "",
      contacto_nombre: "",
      contacto_email: "",
      contacto_telefono: "",
      fecha_emision: fechaHoyISO(),
      fecha_vigencia: sumarDias(fechaHoyISO(), 15),
      estado: "borrador",
      notas: "",
    });
  }

  // Duplicar para otra sucursal: copia productos, precios, vigencia y notas en
  // una cotización NUEVA (folio propio al guardar) y deja el cliente en blanco
  // para elegir el contacto de la otra sucursal / mall.
  function duplicarCotizacion() {
    if (!cotizEdit) return;
    const origen = cotizEdit.folio || "";
    setCotizClienteTipo("existente");
    setBuscarCotizCliente("");
    setItemsCotiz((prev) => prev.map((it, i) => ({ ...it, key: "dup-" + Date.now() + "-" + i, id: undefined })));
    setCotizEdit({
      _nuevo: true,
      cliente_id: null,
      cliente_nombre: "",
      es_potencial: false,
      rut_empresa: "",
      razon_social: "",
      contacto_nombre: "",
      contacto_email: "",
      contacto_telefono: "",
      fecha_emision: fechaHoyISO(),
      fecha_vigencia: cotizEdit.fecha_vigencia || sumarDias(fechaHoyISO(), 15),
      estado: "borrador",
      notas: cotizEdit.notas || "",
      incluir_condicion: !!cotizEdit.incluir_condicion,
    });
    setOkCotiz("Copia de " + origen + ": elige el contacto de la otra sucursal y guarda o envía (tendrá su propio folio).");
  }

  async function abrirCotizacion(c) {
    setOkCotiz("");
    setCotizClienteTipo(c.cliente_id ? "existente" : "potencial");
    setBuscarCotizCliente("");
    const cli = c.cliente_id ? clientes.find((x) => x.id === c.cliente_id) : null;
    setCotizEdit({ ...c, _nuevo: false, cliente_nombre: cli ? cli.nombre : "" });
    const { data } = await supabase.from("cotizacion_items").select("*").eq("cotizacion_id", c.id).order("orden");
    setItemsCotiz(
      (data || []).map((l) => {
        // Los ítems del catálogo de equipos/planes se guardan con producto_id
        // null (no tienen FK a productos); se re-vincula por nombre para que
        // el <select> quede bien seleccionado al reabrir.
        let producto_id = l.producto_id;
        if (!producto_id) {
          // Coincidencia exacta o por prefijo (p. ej. "Bomba de agua USB — verde…").
          const match = CATALOGO_EQUIPOS_COTIZ.find((p) => p.nombre === l.nombre_producto)
            || CATALOGO_EQUIPOS_COTIZ.find((p) => String(l.nombre_producto || "").startsWith(p.nombre));
          // Línea personalizada (descuento, texto libre): se conserva tal cual.
          producto_id = match ? match.id : "eq-custom";
        }
        return {
          key: l.id,
          producto_id,
          nombre: l.nombre_producto,
          cantidad: l.cantidad,
          precio_unit: l.precio_unit,
          incluir_ficha: !!l.incluir_ficha,
        };
      })
    );
  }

  function elegirClienteCotiz(c) {
    setCotizEdit((prev) => ({
      ...prev,
      cliente_id: c.id,
      cliente_nombre: c.nombre,
      es_potencial: false,
      rut_empresa: c.rut || "",
      razon_social: c.razon_social || "",
      contacto_email: c.email || "",
      contacto_telefono: c.telefono || "",
    }));
    setBuscarCotizCliente("");
  }

  const resultadosCotizCliente = useMemo(() => {
    const q = buscarCotizCliente.trim().toLowerCase();
    if (!q) return [];
    return clientes
      .filter((c) => c.activo !== false)
      .filter(
        (c) =>
          (c.nombre || "").toLowerCase().includes(q) ||
          (c.rut || "").toLowerCase().includes(q) ||
          (c.codigo_cliente || "").toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [buscarCotizCliente, clientes]);

  // Catálogo del selector de "Productos" en Cotizaciones: los productos reales
  // (recargas/despacho, tal como en Nuevo pedido) + el catálogo de equipos y
  // planes que solo se cotizan (CATALOGO_EQUIPOS_COTIZ, no vive en Supabase).
  const catalogoCotiz = useMemo(() => {
    const reales = productos.map((p) => ({ ...p, grupo: p.familia || "Recargas y despacho" }));
    return [...reales, ...CATALOGO_EQUIPOS_COTIZ];
  }, [productos]);
  const catalogoCotizPorGrupo = useMemo(() => {
    const mapa = {};
    catalogoCotiz.forEach((p) => {
      const g = p.grupo || "Otros";
      if (!mapa[g]) mapa[g] = [];
      mapa[g].push(p);
    });
    return mapa;
  }, [catalogoCotiz]);

  function agregarLineaCotiz() {
    const prod = catalogoCotiz[0];
    setItemsCotiz((prev) => [
      ...prev,
      {
        key: crypto.randomUUID(),
        producto_id: prod ? prod.id : null,
        nombre: prod ? prod.nombre : "",
        cantidad: 1,
        precio_unit: prod ? precioSugerido(prod, 1, tramos) : 0,
        incluir_ficha: false,
      },
    ]);
  }
  function quitarLineaCotiz(key) {
    setItemsCotiz((prev) => prev.filter((it) => it.key !== key));
  }
  function cambiarProductoCotizLinea(key, producto_id) {
    setItemsCotiz((prev) =>
      prev.map((it) => {
        if (it.key !== key) return it;
        const prod = catalogoCotiz.find((p) => p.id === producto_id);
        return {
          ...it,
          producto_id,
          nombre: prod ? prod.nombre : "",
          precio_unit: prod ? precioSugerido(prod, it.cantidad, tramos) : it.precio_unit,
          // Cambió el producto: la ficha técnica marcada correspondía al anterior.
          incluir_ficha: false,
        };
      })
    );
  }
  function cambiarCantidadCotizLinea(key, cantidad) {
    setItemsCotiz((prev) =>
      prev.map((it) => {
        if (it.key !== key) return it;
        const prod = catalogoCotiz.find((p) => p.id === it.producto_id);
        return { ...it, cantidad, precio_unit: prod ? precioSugerido(prod, cantidad, tramos) : it.precio_unit };
      })
    );
  }
  function cambiarPrecioCotizLinea(key, precio_unit) {
    setItemsCotiz((prev) => prev.map((it) => (it.key === key ? { ...it, precio_unit } : it)));
  }

  const totalCotiz = itemsCotiz.reduce((s, it) => s + Math.round((Number(it.cantidad) || 0) * (Number(it.precio_unit) || 0)), 0);

  // ── Fichas técnicas de producto (opcionales por línea) ─────────
  // Productos reales (con FK válida a `productos`) se identifican por
  // producto_id; los ítems del catálogo fijo de equipos/planes ("eq-…", sin
  // fila en `productos`) se identifican por nombre — mismo criterio que ya
  // usa guardarCotizacion() para decidir qué producto_id persistir.
  function refProductoFicha(it) {
    const esCatalogoFijo = !it.producto_id || String(it.producto_id).startsWith("eq-");
    return esCatalogoFijo
      ? { producto_id: null, producto_nombre: it.nombre || "" }
      : { producto_id: it.producto_id, producto_nombre: null };
  }
  function keyFicha(it) {
    const { producto_id, producto_nombre } = refProductoFicha(it);
    return producto_id ? "id:" + producto_id : "nom:" + producto_nombre;
  }

  async function cargarFichaProducto(it) {
    const k = keyFicha(it);
    if (fichasProducto[k] !== undefined) return fichasProducto[k];
    const { producto_id, producto_nombre } = refProductoFicha(it);
    try {
      let q = supabase.from("fichas_producto").select("*").eq("activa", true);
      q = producto_id ? q.eq("producto_id", producto_id) : q.eq("producto_nombre", producto_nombre);
      const { data, error } = await q.maybeSingle();
      if (error) throw error;
      let ficha = data || null;
      // Sin ficha propia: se usa la ficha base cuyo nombre sea el inicio del
      // nombre de la línea (ej. "Bomba de agua USB" para
      // "Bomba de agua USB — negra con aro morado"). Se marca _base para que
      // un ajuste puntual cree una ficha propia sin tocar la base.
      if (!ficha && !producto_id && producto_nombre) {
        const { data: bases } = await supabase
          .from("fichas_producto")
          .select("*")
          .eq("activa", true)
          .is("producto_id", null);
        const candidata = (bases || [])
          .filter((b) => b.producto_nombre && producto_nombre.startsWith(b.producto_nombre))
          .sort((a, b) => b.producto_nombre.length - a.producto_nombre.length)[0];
        if (candidata) ficha = { ...candidata, _base: true };
      }
      setFichasProducto((prev) => ({ ...prev, [k]: ficha }));
      return ficha;
    } catch (e) {
      setFichasProducto((prev) => ({ ...prev, [k]: null }));
      return null;
    }
  }

  function toggleFichaCotizLinea(key, incluir) {
    setItemsCotiz((prev) => prev.map((it) => (it.key === key ? { ...it, incluir_ficha: incluir } : it)));
    if (incluir) {
      const it = itemsCotiz.find((x) => x.key === key);
      if (it) cargarFichaProducto(it);
    }
  }

  async function cargarListaFichas() {
    const { data, error } = await supabase
      .from("fichas_producto")
      .select("id, producto_id, producto_nombre, descripcion, garantia, specs, imagen_url, activa, actualizado_en")
      .order("producto_nombre");
    if (!error) setListaFichas(data || []);
  }
  function abrirFichaBiblioteca(f) {
    setOkFicha("");
    setFichaEditDraft(f
      ? { ...f, specs: Array.isArray(f.specs) ? f.specs : [] }
      : { id: null, producto_id: null, producto_nombre: "", descripcion: "", imagen_url: "", garantia: "", specs: [] });
    setFichaEditKey("lib:" + (f ? f.id : "nueva"));
  }
  async function cambiarActivaFicha(f, activa) {
    const { error } = await supabase.from("fichas_producto").update({ activa }).eq("id", f.id);
    if (!error) { setFichasProducto({}); cargarListaFichas(); }
  }

  async function abrirEditorFicha(it) {
    setOkFicha("");
    const existente = await cargarFichaProducto(it);
    const { producto_id, producto_nombre } = refProductoFicha(it);
    if (existente && existente._base) {
      setOkFicha("Partiendo de la ficha base «" + existente.producto_nombre + "». Al guardar se crea una ficha propia para «" + (producto_nombre || it.nombre) + "»; la base no cambia.");
    }
    setFichaEditDraft(
      existente && existente._base
        ? { ...existente, _base: undefined, id: null, producto_id: null, producto_nombre: producto_nombre || it.nombre, specs: Array.isArray(existente.specs) ? existente.specs : [] }
        : existente
        ? { ...existente, specs: Array.isArray(existente.specs) ? existente.specs : [] }
        : { id: null, producto_id, producto_nombre: producto_nombre || it.nombre, descripcion: "", imagen_url: "", garantia: "", specs: [] }
    );
    setFichaEditKey(it.key);
  }
  function cerrarEditorFicha() {
    setFichaEditKey(null);
    setFichaEditDraft(null);
  }
  function agregarSpecFicha() {
    setFichaEditDraft((prev) => ({ ...prev, specs: [...(prev.specs || []), { label: "", value: "" }] }));
  }
  function cambiarSpecFicha(i, campo, val) {
    setFichaEditDraft((prev) => ({
      ...prev,
      specs: prev.specs.map((s, idx) => (idx === i ? { ...s, [campo]: val } : s)),
    }));
  }
  function quitarSpecFicha(i) {
    setFichaEditDraft((prev) => ({ ...prev, specs: prev.specs.filter((_, idx) => idx !== i) }));
  }

  // Imagen de la ficha técnica se guarda localmente (base64 en la propia
  // fila de fichas_producto), sin depender de Storage externo: se lee el
  // archivo elegido, se redimensiona a un máximo razonable con canvas para
  // no inflar la base de datos, y se comprime a JPEG.
  function elegirImagenFichaLocal(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = ""; // permite volver a elegir el mismo archivo si se quita y se re-agrega
    if (!file) return;
    setOkFicha("");
    const lector = new FileReader();
    lector.onload = () => {
      const img = new Image();
      img.onload = () => {
        const MAX = 640;
        let { width, height } = img;
        if (width > MAX || height > MAX) {
          const ratio = Math.min(MAX / width, MAX / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        setFichaEditDraft((prev) => ({ ...prev, imagen_url: dataUrl }));
      };
      img.onerror = () => setOkFicha("Error: no se pudo leer la imagen elegida.");
      img.src = lector.result;
    };
    lector.onerror = () => setOkFicha("Error: no se pudo leer el archivo.");
    lector.readAsDataURL(file);
  }
  function quitarImagenFicha() {
    setFichaEditDraft((prev) => ({ ...prev, imagen_url: "" }));
  }

  async function guardarFicha() {
    if (!fichaEditDraft) return;
    if (!fichaEditDraft.producto_id && !(fichaEditDraft.producto_nombre || "").trim()) {
      setOkFicha("Error: escribe el nombre del producto (tal como aparecerá en la cotización).");
      return;
    }
    setGuardandoFicha(true);
    setOkFicha("");
    try {
      const specsLimpias = (fichaEditDraft.specs || []).filter((s) => (s.label || "").trim() || (s.value || "").trim());
      const patch = {
        producto_id: fichaEditDraft.producto_id || null,
        producto_nombre: fichaEditDraft.producto_id ? null : (fichaEditDraft.producto_nombre || null),
        descripcion: fichaEditDraft.descripcion || null,
        imagen_url: fichaEditDraft.imagen_url || null,
        garantia: fichaEditDraft.garantia || null,
        specs: specsLimpias,
        activa: true,
      };
      let row;
      if (fichaEditDraft.id) {
        const { data, error } = await supabase.from("fichas_producto").update(patch).eq("id", fichaEditDraft.id).select().single();
        if (error) throw error;
        row = data;
      } else {
        // Ya se comprobó al abrir el editor (cargarFichaProducto) que no
        // existía ficha previa para este producto_id/nombre, así que un
        // insert directo es correcto; un upsert con onConflict no calza
        // aquí porque los índices únicos son parciales (WHERE … IS NOT
        // NULL) y Postgres no lo resuelve vía ON CONFLICT(columna).
        const { data, error } = await supabase.from("fichas_producto").insert(patch).select().single();
        if (error) throw error;
        row = data;
      }
      const it = itemsCotiz.find((x) => x.key === fichaEditKey);
      if (it) setFichasProducto((prev) => ({ ...prev, [keyFicha(it)]: row }));
      setOkFicha("Ficha técnica guardada.");
      if (String(fichaEditKey).startsWith("lib:")) { setFichasProducto({}); cargarListaFichas(); }
      cerrarEditorFicha();
    } catch (e) {
      setOkFicha("Error: " + mensajeError(e, "No se pudo guardar la ficha técnica."));
    } finally {
      setGuardandoFicha(false);
    }
  }

  function validarCotiz() {
    if (!cotizEdit) return "";
    if (cotizClienteTipo === "existente" && !cotizEdit.cliente_id) return "Elige un cliente existente.";
    if (cotizClienteTipo === "potencial") {
      if (!cotizEdit.rut_empresa || !rutValido(cotizEdit.rut_empresa)) return "Ingresa un RUT de empresa válido.";
      if (!(cotizEdit.razon_social || "").trim()) return "Ingresa la razón social del potencial cliente.";
    }
    if (itemsCotiz.length === 0) return "Agrega al menos un producto.";
    if (itemsCotiz.some((it) => !it.producto_id || Number(it.cantidad) <= 0)) return "Revisa cantidades y productos de las líneas.";
    return "";
  }

  async function guardarCotizacion() {
    if (!cotizEdit) return null;
    const err = validarCotiz();
    if (err) { setOkCotiz("Error: " + err); return null; }
    setGuardandoCotiz(true);
    setOkCotiz("");
    try {
      let folio = cotizEdit.folio;
      if (cotizEdit._nuevo) {
        const { data: f, error: eFolio } = await supabase.rpc("siguiente_folio_cotizacion");
        if (eFolio) throw eFolio;
        folio = typeof f === "string" ? f : Array.isArray(f) ? f[0] : null;
        if (!folio) throw new Error("La base no devolvió un folio.");
      }
      const patch = {
        folio,
        cliente_id: cotizClienteTipo === "existente" ? cotizEdit.cliente_id : null,
        es_potencial: cotizClienteTipo === "potencial",
        rut_empresa: cotizEdit.rut_empresa || null,
        razon_social: cotizEdit.razon_social || null,
        contacto_nombre: cotizEdit.contacto_nombre || null,
        contacto_email: cotizEdit.contacto_email || null,
        contacto_telefono: cotizEdit.contacto_telefono || null,
        fecha_emision: cotizEdit.fecha_emision,
        fecha_vigencia: cotizEdit.fecha_vigencia || null,
        estado: cotizEdit.estado || "borrador",
        notas: cotizEdit.notas || null,
        incluir_condicion: !!cotizEdit.incluir_condicion,
        subtotal: totalCotiz,
        descuento_total: 0,
        total: totalCotiz,
        creado_por: perfilNombre || null,
      };
      let cotizId = cotizEdit.id;
      if (cotizEdit._nuevo) {
        const { data, error } = await supabase.from("cotizaciones").insert(patch).select().single();
        if (error) throw error;
        cotizId = data.id;
      } else {
        const { error } = await supabase.from("cotizaciones").update(patch).eq("id", cotizEdit.id);
        if (error) throw error;
      }
      await supabase.from("cotizacion_items").delete().eq("cotizacion_id", cotizId);
      const filas = itemsCotiz.map((it, i) => ({
        cotizacion_id: cotizId,
        // El catálogo de equipos/planes usa ids "eq-…" que no existen en la
        // tabla productos (no tienen FK válida): se guarda null y el nombre
        // queda igual como snapshot en nombre_producto.
        producto_id: it.producto_id && !String(it.producto_id).startsWith("eq-") ? it.producto_id : null,
        nombre_producto: it.nombre,
        cantidad: Number(it.cantidad) || 0,
        precio_unit: Number(it.precio_unit) || 0,
        subtotal: Math.round((Number(it.cantidad) || 0) * (Number(it.precio_unit) || 0)),
        incluir_ficha: !!it.incluir_ficha,
        orden: i,
      }));
      if (filas.length) {
        const { error: eItems } = await supabase.from("cotizacion_items").insert(filas);
        if (eItems) throw eItems;
      }
      setOkCotiz("Cotización " + folio + " guardada.");
      setCotizEdit((prev) => ({ ...prev, _nuevo: false, id: cotizId, folio }));
      await cargarCotizaciones();
      return { id: cotizId, folio };
    } catch (e) {
      setOkCotiz("Error: " + mensajeError(e, "No se pudo guardar la cotización."));
      return null;
    } finally {
      setGuardandoCotiz(false);
    }
  }

  async function cambiarEstadoCotiz(c, estado) {
    try {
      const { error } = await supabase.from("cotizaciones").update({ estado }).eq("id", c.id);
      if (error) throw error;
      setCotizaciones((prev) => prev.map((x) => (x.id === c.id ? { ...x, estado } : x)));
      if (cotizEdit && cotizEdit.id === c.id) setCotizEdit((prev) => ({ ...prev, estado }));
    } catch (e) {
      setOkCotiz("Error: " + mensajeError(e, "No se pudo cambiar el estado."));
    }
  }

  // Al procesar: si la cotización era de un potencial (sin cliente_id), recién
  // aquí se crea la ficha real en `clientes` y queda enlazada; si ya tenía
  // cliente existente, solo se marca como procesada.
  async function procesarCotizacion(c) {
    setProcesandoCotiz(true);
    setOkCotiz("");
    try {
      let clienteId = c.cliente_id;
      if (!clienteId) {
        if (!c.rut_empresa || !c.razon_social) throw new Error("Falta RUT o razón social del potencial cliente.");
        const nuevoCli = {
          nombre: c.razon_social,
          rut: c.rut_empresa,
          codigo_cliente: siguienteCodigoCliente(),
          telefono: c.contacto_telefono || null,
          email: c.contacto_email || null,
          es_empresa: true,
          razon_social: c.razon_social,
          activo: true,
          notas: c.contacto_nombre ? "Contacto: " + c.contacto_nombre + " (desde cotización " + c.folio + ")" : ("Creado desde cotización " + c.folio),
        };
        const { data, error } = await supabase.from("clientes").insert(nuevoCli).select().single();
        if (error) throw error;
        clienteId = data.id;
        setClientes((prev) => [...prev, data]);
      }
      const { error: eUp } = await supabase
        .from("cotizaciones")
        .update({ estado: "procesada", cliente_id: clienteId, procesada_at: new Date().toISOString() })
        .eq("id", c.id);
      if (eUp) throw eUp;
      setCotizaciones((prev) => prev.map((x) => (x.id === c.id ? { ...x, estado: "procesada", cliente_id: clienteId } : x)));
      if (cotizEdit && cotizEdit.id === c.id) setCotizEdit((prev) => ({ ...prev, estado: "procesada", cliente_id: clienteId, _nuevo: false }));
      setOkCotiz("Cotización procesada" + (c.cliente_id ? "." : ": cliente creado en la ficha de Clientes."));
    } catch (e) {
      setOkCotiz("Error: " + mensajeError(e, "No se pudo procesar la cotización."));
    } finally {
      setProcesandoCotiz(false);
    }
  }

  // Carga jsPDF desde CDN una sola vez (mismo patrón que el mapa con Leaflet).
  function cargarJsPDF() {
    return new Promise((resolve, reject) => {
      if (window.jspdf && window.jspdf.jsPDF) return resolve(window.jspdf.jsPDF);
      const existente = document.getElementById("jspdf-js");
      if (existente) {
        existente.addEventListener("load", () => resolve(window.jspdf.jsPDF));
        existente.addEventListener("error", reject);
        return;
      }
      const s = document.createElement("script");
      s.id = "jspdf-js";
      s.src = "https://unpkg.com/jspdf@2.5.1/dist/jspdf.umd.min.js";
      s.onload = () => resolve(window.jspdf.jsPDF);
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  // Descarga una imagen (URL pública, ej. Supabase Storage) y la convierte a
  // data URL base64 para poder insertarla con doc.addImage(). Si la URL no
  // es accesible (CORS, 404, red), retorna null y la ficha se imprime sin
  // imagen en vez de romper la generación del PDF completo.
  function imagenUrlABase64(url) {
    return new Promise((resolve) => {
      fetch(url)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("fetch imagen falló"))))
        .then(
          (blob) =>
            new Promise((res, rej) => {
              const reader = new FileReader();
              reader.onload = () => res(reader.result);
              reader.onerror = rej;
              reader.readAsDataURL(blob);
            })
        )
        .then(resolve)
        .catch(() => resolve(null));
    });
  }

  // opts.base64 = true: no descarga; devuelve el PDF como data URI para
  // adjuntarlo al correo (botón "Emitir y enviar"). Es el mismo PDF.
  async function descargarPdfCotizacion(c, items, opts = {}) {
    setGenerandoPdfCotiz(true);
    try {
      const jsPDF = await cargarJsPDF();
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const M = 48;
      let y = 56;

      // Total real: se recalcula desde las líneas vigentes en pantalla, no
      // desde c.total (que puede venir vacío/desactualizado si la cotización
      // no se ha guardado con las líneas actuales). Esto era la causa del
      // bug "Total: $0" al emitir.
      const totalPdf = items.reduce((s, it) => s + Math.round((Number(it.cantidad) || 0) * (Number(it.precio_unit) || 0)), 0);

      const LOGO_W = 48, LOGO_H = 48;
      try {
        doc.addImage(LOGO_AQUATRISQ_B64, "JPEG", M, y - 34, LOGO_W, LOGO_H);
      } catch (eLogo) { /* si falla el logo, se sigue igual con el texto */ }
      const textX = M + LOGO_W + 10;

      doc.setFont("helvetica", "bold"); doc.setFontSize(18);
      doc.text("Aquatrisq", textX, y);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(90);
      y += 16;
      doc.text("Distribución de agua purificada · Región Metropolitana", textX, y);
      y += 12;
      doc.text("Instagram @aquatrisq", textX, y);
      doc.setTextColor(0);

      doc.setFont("helvetica", "bold"); doc.setFontSize(14);
      doc.text("COTIZACIÓN " + (c.folio || ""), 595 - M, 56, { align: "right" });
      doc.setFont("helvetica", "normal"); doc.setFontSize(9);
      doc.text("Fecha emisión: " + (c.fecha_emision || "-"), 595 - M, 74, { align: "right" });
      doc.text("Válida hasta: " + (c.fecha_vigencia || "-"), 595 - M, 88, { align: "right" });
      doc.setFont("helvetica", "bold");
      doc.text("Estado: " + (ESTADO_COTIZ_LABEL[c.estado] || c.estado || ""), 595 - M, 102, { align: "right" });

      y = 128;
      doc.setDrawColor(210); doc.line(M, y, 595 - M, y);
      y += 22;

      doc.setFont("helvetica", "bold"); doc.setFontSize(11);
      doc.text("Cliente", M, y);
      y += 16;
      doc.setFont("helvetica", "normal"); doc.setFontSize(10);
      const nombreCli = c.cliente_id ? (c.cliente_nombre || c.razon_social || "") : (c.razon_social || "");
      doc.text(nombreCli || "-", M, y); y += 14;
      if (c.rut_empresa) { doc.text("RUT: " + c.rut_empresa, M, y); y += 14; }
      if (c.contacto_nombre) { doc.text("Contacto: " + c.contacto_nombre, M, y); y += 14; }
      if (c.contacto_email) { doc.text("Email: " + c.contacto_email, M, y); y += 14; }
      if (c.contacto_telefono) { doc.text("Teléfono: " + c.contacto_telefono, M, y); y += 14; }

      y += 12;
      doc.setDrawColor(210); doc.line(M, y, 595 - M, y);
      y += 24;

      // Tabla de ítems (dibujada a mano: sin dependencias extra).
      const colX = { desc: M, cant: 330, precio: 400, sub: 490 };
      doc.setFont("helvetica", "bold"); doc.setFontSize(9);
      doc.text("Producto", colX.desc, y);
      doc.text("Cant.", colX.cant, y);
      doc.text("Precio unit.", colX.precio, y);
      doc.text("Subtotal", colX.sub, y);
      y += 8;
      doc.setDrawColor(150); doc.line(M, y, 595 - M, y);
      y += 16;

      doc.setFont("helvetica", "normal");
      items.forEach((it) => {
        if (y > 720) { doc.addPage(); y = 56; }
        const sub = Math.round((Number(it.cantidad) || 0) * (Number(it.precio_unit) || 0));
        doc.text(String(it.nombre || ""), colX.desc, y, { maxWidth: 270 });
        doc.text(String(it.cantidad), colX.cant, y);
        doc.text(CLP(it.precio_unit), colX.precio, y);
        doc.text(CLP(sub), colX.sub, y);
        y += 18;
      });

      y += 10;
      doc.setDrawColor(210); doc.line(M, y, 595 - M, y);
      y += 22;
      doc.setFont("helvetica", "bold"); doc.setFontSize(12);
      doc.text("Total: " + CLP(totalPdf), 595 - M, y, { align: "right" });
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(90);
      doc.text("Precios con IVA incluido", 595 - M, y + 13, { align: "right" });
      doc.setTextColor(0);
      y += 10;

      // Medios de pago (fijo, se imprime en toda cotización).
      y += 26;
      doc.setFont("helvetica", "bold"); doc.setFontSize(10);
      doc.text("Medios de pago", M, y); y += 14;
      doc.setFont("helvetica", "normal"); doc.setFontSize(9);
      doc.text(MEDIOS_PAGO_COTIZ.join(" · "), M, y);
      y += 16;

      // Condición de recargo por pago a 30 días (fija, política comercial).
      doc.setFont("helvetica", "italic"); doc.setFontSize(8.5); doc.setTextColor(90);
      const lineasRecargo = doc.splitTextToSize(RECARGO_PAGO_30_DIAS.texto, 595 - M * 2);
      doc.text(lineasRecargo, M, y);
      doc.setTextColor(0);
      y += lineasRecargo.length * 11 + 8;

      // Condición especial del cliente (por RUT), automática.
      const condicion = c.incluir_condicion ? await cargarCondicionCotiz(c) : null;
      if (condicion) {
        y += 12;
        if (y > 700) { doc.addPage(); y = 56; }
        doc.setFont("helvetica", "normal"); doc.setFontSize(9);
        const lineasCond = doc.splitTextToSize(condicion.texto, 595 - M * 2 - 24);
        const altoCaja = 26 + lineasCond.length * 11 + 8;
        doc.setDrawColor(13, 148, 136); doc.setFillColor(240, 253, 250);
        doc.roundedRect(M, y - 4, 595 - M * 2, altoCaja, 4, 4, "FD");
        doc.setTextColor(13, 148, 136);
        doc.setFont("helvetica", "bold"); doc.setFontSize(10);
        doc.text(condicion.titulo, M + 10, y + 12);
        doc.setTextColor(0);
        doc.setFont("helvetica", "normal"); doc.setFontSize(9);
        doc.text(lineasCond, M + 10, y + 28);
        y += altoCaja + 4;
        doc.setDrawColor(0);
      }

      if (c.notas) {
        y += 12;
        if (y > 720) { doc.addPage(); y = 56; }
        doc.setFont("helvetica", "bold"); doc.setFontSize(10);
        doc.text("Notas / condiciones", M, y); y += 14;
        doc.setFont("helvetica", "normal"); doc.setFontSize(9);
        const lineas = doc.splitTextToSize(c.notas, 595 - M * 2);
        doc.text(lineas, M, y);
      }

      // Fichas técnicas opcionales: una página por cada línea marcada con
      // "Incluir ficha técnica en el PDF". Se buscan en fichas_producto (no
      // se asume que ya estén en caché, por si la cotización se abrió y se
      // descargó el PDF sin pasar por el checkbox en esta sesión).
      const itemsConFicha = items.filter((it) => it.incluir_ficha);
      for (const it of itemsConFicha) {
        const ficha = await cargarFichaProducto(it);
        if (!ficha) continue;

        doc.addPage();
        let fy = 56;
        doc.setFont("helvetica", "bold"); doc.setFontSize(16);
        doc.text("Ficha técnica", M, fy);
        fy += 8;
        doc.setDrawColor(210); doc.line(M, fy, 595 - M, fy);
        fy += 24;

        doc.setFont("helvetica", "bold"); doc.setFontSize(13);
        doc.text(String(it.nombre || ficha.producto_nombre || ""), M, fy);
        fy += 20;

        // Imagen (opcional, mejor esfuerzo). La ficha guarda la imagen
        // localmente como data URL base64 (elegida desde el computador), así
        // que normalmente no hace falta red; si en algún caso quedó una URL
        // http (ficha antigua), se intenta descargar igual.
        if (ficha.imagen_url) {
          try {
            const esDataUrl = ficha.imagen_url.startsWith("data:");
            const b64Img = esDataUrl ? ficha.imagen_url : await imagenUrlABase64(ficha.imagen_url);
            if (b64Img) {
              const formato = /^data:image\/png/i.test(b64Img) ? "PNG" : "JPEG";
              doc.addImage(b64Img, formato, M, fy, 160, 160);
            }
          } catch (eImg) { /* se omite la imagen si no se puede cargar */ }
        }
        const specX = ficha.imagen_url ? M + 176 : M;
        const specW = ficha.imagen_url ? 595 - M - specX : 595 - M * 2;
        let sy = fy;

        if (ficha.descripcion) {
          doc.setFont("helvetica", "normal"); doc.setFontSize(9.5);
          const lineasDesc = doc.splitTextToSize(ficha.descripcion, specW);
          doc.text(lineasDesc, specX, sy);
          sy += lineasDesc.length * 12 + 10;
        }
        if (ficha.garantia) {
          doc.setFont("helvetica", "bold"); doc.setFontSize(9.5);
          doc.text("Garantía: ", specX, sy);
          doc.setFont("helvetica", "normal");
          doc.text(String(ficha.garantia), specX + 52, sy);
          sy += 16;
        }
        if (Array.isArray(ficha.specs) && ficha.specs.length) {
          sy += 4;
          doc.setFont("helvetica", "bold"); doc.setFontSize(9.5);
          doc.text("Especificaciones", specX, sy); sy += 4;
          doc.setDrawColor(210); doc.line(specX, sy + 4, specX + specW, sy + 4);
          sy += 18;
          doc.setFont("helvetica", "normal"); doc.setFontSize(9);
          ficha.specs.forEach((s) => {
            if (!s.label && !s.value) return;
            if (sy > 760) { doc.addPage(); sy = 56; }
            doc.setFont("helvetica", "bold");
            doc.text(String(s.label || ""), specX, sy);
            doc.setFont("helvetica", "normal");
            doc.text(String(s.value || ""), specX + 130, sy, { maxWidth: specW - 130 });
            sy += 15;
          });
        }
        fy = Math.max(fy + (ficha.imagen_url ? 172 : 0), sy);
      }

      if (opts.base64) return doc.output("datauristring");
      doc.save("Cotizacion-" + (c.folio || "sin-folio") + ".pdf");
    } catch (e) {
      if (opts.base64) throw e;
      setOkCotiz("Error: " + mensajeError(e, "No se pudo generar el PDF."));
    } finally {
      setGenerandoPdfCotiz(false);
    }
  }

  // dd-mm-aaaa a partir del input type="date" (yyyy-mm-dd), para que calce
  // con el formato que ya usa César al redactar los correos a mano.
  function formatearFechaCL(iso) {
    if (!iso) return "-";
    const [y, m, d] = iso.split("-");
    if (!y || !m || !d) return iso;
    return d + "-" + m + "-" + y;
  }

  // Texto de envío por correo para una cotización: mismo formato que el
  // redactado manualmente (estimados + adjunto cotización + vigencia +
  // medios de pago + recargo 30 días + cierre), pero armado con los datos
  // reales de la cotización para copiar/pegar sin reescribirlo cada vez.
  function textoEnvioCotiz(c, items) {
    const nombreCli = c.cliente_id ? (c.cliente_nombre || c.razon_social || "") : (c.razon_social || "");
    const productos = items.map((it) => it.nombre).filter(Boolean).join(", ");
    const asunto = "Cotización " + (c.folio || "") + " – Aquatrisq";
    const cuerpo =
      "Estimados " + (nombreCli || "-") + "\n" +
      "Adjunto cotización " + (c.folio || "") + " por " + (productos || "los productos cotizados") + ", válida hasta " + formatearFechaCL(c.fecha_vigencia) + ".\n" +
      "Medios de pago: transferencia bancaria o pago online. Pagos a 30 días tienen un recargo del 30% sobre el valor cotizado (aplica a clientes con antigüedad superior a un año y sujeto a evaluación crediticia).\n" +
      "Quedamos atentos a cualquier consulta para avanzar.\n" +
      "Saludos,\n" +
      "Aquatrisq";
    return { asunto, cuerpo };
  }

  // Correo sugerido para la cotización: el de la ficha del cliente si es
  // existente; si no, el correo de contacto de la cotización.
  // RUT normalizado de la cotización: el de la ficha si es cliente existente,
  // si no el RUT de empresa del potencial. Sin puntos ni guion, mayúsculas.
  function rutCotiz(c) {
    if (!c) return "";
    const cli = c.cliente_id ? clientes.find((x) => x.id === c.cliente_id) : null;
    const rut = (cli && cli.rut) || c.rut_empresa || "";
    return String(rut).replace(/[.\-\s]/g, "").toUpperCase();
  }
  async function cargarCondicionCotiz(c) {
    const rut = rutCotiz(c);
    if (!rut) return null;
    const { data, error } = await supabase
      .from("condiciones_cotizacion")
      .select("titulo, texto")
      .eq("rut", rut)
      .eq("activo", true)
      .maybeSingle();
    if (error) return null;
    return data || null;
  }

  // Vista previa en el editor: qué condición especial se imprimirá.
  const rutCotizActual = rutCotiz(cotizEdit);
  useEffect(() => {
    let vivo = true;
    if (!rutCotizActual) { setCondicionCotiz(null); return; }
    cargarCondicionCotiz(cotizEdit).then((c) => { if (vivo) setCondicionCotiz(c); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rutCotizActual]);

  function correoDestinoCotiz(c) {
    const cli = c.cliente_id ? clientes.find((x) => x.id === c.cliente_id) : null;
    return String((cli && cli.email) || c.contacto_email || "").trim();
  }

  // "Emitir y enviar": guarda, genera el PDF y lo envía por correo al cliente
  // (función enviar-cotizacion). Copia a quien envía. Pasa a "Enviada".
  async function enviarCotizacionCorreo() {
    if (!cotizEdit || enviandoCotiz) return;
    const sugerido = correoDestinoCotiz(cotizEdit);
    const para = window.prompt(
      "Se enviará la cotización por correo con el PDF adjunto (te llega copia).\n\nConfirma o corrige el correo del destinatario:",
      sugerido
    );
    if (para === null) return; // canceló
    const correo = para.trim();
    if (!/^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i.test(correo)) {
      setOkCotiz("Error: el correo «" + correo + "» no es válido.");
      return;
    }
    setEnviandoCotiz(true);
    setOkCotiz("");
    try {
      const guardada = await guardarCotizacion();
      if (!guardada) return; // el error ya quedó en pantalla
      // El PDF que viaja ya dice "Enviada" (si estaba en borrador o vencida).
      const estadoPdf = ["borrador", "vencida"].includes(cotizEdit.estado) ? "enviada" : cotizEdit.estado;
      const c = { ...cotizEdit, id: guardada.id, folio: guardada.folio, estado: estadoPdf };
      const pdf = await descargarPdfCotizacion(c, itemsCotiz, { base64: true });
      if (!pdf) throw new Error("No se pudo generar el PDF.");
      const { data, error } = await supabase.functions.invoke("enviar-cotizacion", {
        body: { cotizacion_id: guardada.id, para: correo, pdf_base64: pdf },
      });
      if (error) {
        let msg = error.message;
        try { const b = await error.context.json(); if (b && b.error) msg = b.error; } catch (_) { /* sin cuerpo */ }
        throw new Error(msg);
      }
      if (!data || !data.ok) throw new Error((data && data.error) || "No se pudo enviar el correo.");
      const ahora = new Date().toISOString();
      setCotizEdit((prev) => ({
        ...prev,
        estado: data.estado || prev.estado,
        enviada_at: ahora,
        enviada_a: [data.para, ...(data.cc || [])],
        envios_count: (Number(prev.envios_count) || 0) + 1,
      }));
      await cargarCotizaciones();
      setOkCotiz("Cotización " + guardada.folio + " enviada a " + data.para + (data.cc && data.cc.length ? " (copia a " + data.cc.join(", ") + ")" : "") + ".");
    } catch (e) {
      setOkCotiz("Error: " + mensajeError(e, "No se pudo enviar la cotización."));
    } finally {
      setEnviandoCotiz(false);
    }
  }

  async function copiarTextoEnvioCotiz() {
    if (!cotizEdit) return;
    const { asunto, cuerpo } = textoEnvioCotiz(cotizEdit, itemsCotiz);
    try {
      await navigator.clipboard.writeText(cuerpo);
      setOkCotiz('Texto copiado al portapapeles. Asunto sugerido: "' + asunto + '"');
    } catch (e) {
      setOkCotiz("Error: no se pudo copiar el texto (revisa permisos del navegador).");
    }
  }

  function nuevoCliente() {
    setOkCli("");
    setHistPedidos(null);
    setHistAbierto(null);
    setCliEdit({
      _nuevo: true,
      nombre: "", rut: "", codigo_cliente: siguienteCodigoCliente(), telefono: "", email: "",
      es_empresa: false, razon_social: "", giro: "", marca: "", notas: "",
      activo: true, bloqueado: false, motivo_bloqueo: "",
    });
  }
  function editarCliente(c) {
    setOkCli("");
    setHistPedidos(null);
    setHistAbierto(null);
    setHistItems({});
    setHistEntregas({});
    setSemaforoCli(null);
    setDomEdit(null);
    setOkDom("");
    setErrDom("");
    setCliEdit({ ...c, _nuevo: false });
    calcSemaforo(c);
  }

  // Semáforo de pago: solo si el cliente alguna vez entró en no-pago (Pago = No).
  // Color por la antigüedad de su deuda actual sin cobrar (días desde la entrega).
  async function calcSemaforo(c) {
    if (c && c.lista_negra) {
      setSemaforoCli({ cls: "rojo", dias: 0, label: "Lista negra · deuda incobrable, no se atiende", moroso: true, hayDeuda: true });
      return;
    }
    try {
      const { data: pp } = await supabase
        .from("pedidos")
        .select("numero_guia, cobro_cobrado, cobro_incobrable, cobro_at, cobro_fecha_pago")
        .eq("cliente_id", c.id);
      const guias = (pp || []).map((x) => x.numero_guia).filter(Boolean);
      if (!guias.length) return;
      const { data: ents } = await supabase.from("dt_entregas").select("*").in("guide", guias);
      const pagoNoMap = {};
      (ents || []).forEach((e) => { if (e.guide && esPagoNo(e)) pagoNoMap[e.guide] = e; });
      const conNoPago = (pp || []).filter((x) => pagoNoMap[x.numero_guia]);
      if (!conNoPago.length) return; // nunca entró en no-pago → sin semáforo
      // Días que tardó/lleva en pagar: si está cobrado, entrega→fecha REAL de pago
      // (si pagó antes de la entrega cuenta 0); si no, entrega→hoy.
      let diasMax = 0, diasDeuda = 0, diasHist = 0, hayDeuda = false, contados = 0;
      conNoPago.forEach((x) => {
        const e = pagoNoMap[x.numero_guia];
        const g = e?.gestionado_en ? new Date(e.gestionado_en).getTime() : null;
        if (!g) return;
        let d;
        if (x.cobro_cobrado) {
          // Regla (20-dic-2026): solo cuentan los pagos con FECHA REAL de pago. Antes se anotaba
          // la fecha en que se registraba el cobro (a veces una semana después del pago real),
          // y eso marcaba como lento o moroso a clientes que pagan al día.
          if (!x.cobro_fecha_pago) return;
          const fin = fechaCLaMs(x.cobro_fecha_pago) ?? g;
          d = Math.max(0, Math.floor((fin - g) / 86400000));
          if (d > diasHist) diasHist = d;
          contados++;
        } else if (!x.cobro_incobrable) {
          hayDeuda = true;
          d = Math.floor((Date.now() - g) / 86400000);
          if (d > diasDeuda) diasDeuda = d;
        } else return;
        if (d > diasMax) diasMax = d;
      });
      if (!hayDeuda && !contados) return; // solo pagos sin fecha real → sin semáforo
      let cls;
      if (diasMax >= 16) cls = "rojo"; else if (diasMax >= 6) cls = "amarillo"; else cls = "verde";
      let label;
      if (hayDeuda) {
        // Días de la deuda actual (no del historial); si el historial pesa más, se indica aparte.
        const hist = diasHist > diasDeuda ? `; antes pagó hasta en ${diasHist} días` : "";
        label = (cls === "rojo" ? "Moroso" : cls === "amarillo" ? "Pago lento" : "Al día")
              + ` · deuda actual de ${diasDeuda} día(s)${hist}`;
      } else {
        label = cls === "rojo" ? `Historial moroso · pagó hasta en ${diasMax} días`
              : cls === "amarillo" ? `Pago lento · pagó hasta en ${diasMax} días`
              : `Buen pagador · pagó en ${diasMax} día(s)`;
      }
      setSemaforoCli({ cls, dias: diasMax, label, moroso: cls === "rojo", hayDeuda });
    } catch { /* sin semáforo si falla */ }
  }

  // Historial de pedidos del cliente en edición
  async function verHistorial(c) {
    if (!c) return;
    setCargandoHist(true);
    setErrorHist("");
    setHistAbierto(null);
    setHistEntregas({});
    try {
      const { data, error } = await supabase
        .from("pedidos")
        .select("*")
        .eq("cliente_id", c.id)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      const peds = data || [];
      setHistPedidos(peds);

      // Retorno de DispatchTrack: cruzamos dt_entregas por guide = numero_guia
      const guias = peds.map((p) => p.numero_guia).filter(Boolean);
      if (guias.length) {
        const { data: ents, error: eEnt } = await supabase
          .from("dt_entregas")
          .select("*")
          .in("guide", guias);
        if (!eEnt && ents) {
          const mapa = {};
          ents.forEach((e) => { if (e.guide) mapa[e.guide] = e; });
          setHistEntregas(mapa);
        }
        // Si eEnt existe (p.ej. RLS), no rompemos el historial: solo no se muestra el estado de entrega.
      }
    } catch (e) {
      setErrorHist(mensajeError(e, "No se pudo cargar el historial."));
      setHistPedidos([]);
    } finally {
      setCargandoHist(false);
    }
  }
  async function toggleHistItems(pedidoId) {
    if (histAbierto === pedidoId) { setHistAbierto(null); return; }
    setHistAbierto(pedidoId);
    if (!histItems[pedidoId]) {
      const { data } = await supabase.from("pedido_items").select("*").eq("pedido_id", pedidoId);
      setHistItems((prev) => ({ ...prev, [pedidoId]: data || [] }));
    }
  }
  // ── Cobranza / gestión de cobro ────────────────────────────
  async function abrirPedidoModal(p) {
    const entrega = p.numero_guia ? entregasMap[p.numero_guia] : null;
    setPedidoModal({ pedido: p, entrega });
    setPedidoEdit({
      tipo_pago:      p.tipo_pago || "Transferencia / Medio Digital",
      por_cobrar:     !!p.por_cobrar,
      tipo_documento: p.tipo_documento || "boleta",
      documento_inmediato: !!p.documento_inmediato,
      observacion:    p.observacion || "",
      es_fine:        !!p.es_fine && !p.fine_minimarket,
      fine_minimarket: !!p.es_fine && !!p.fine_minimarket,
    });
    setItemsModal([]);
    setOkPed(""); setErrPed("");
    // Cargar items del pedido
    try {
      const { data: its } = await supabase.from("pedido_items").select("*").eq("pedido_id", p.id);
      setItemsModal((its || []).map((l) => ({ ...l, _key: l.id })));
    } catch { /* sin items */ }
  }

  async function guardarPedidoEdit() {
    if (!pedidoModal || !pedidoEdit) return;
    setGuardandoPed(true); setErrPed(""); setOkPed("");
    try {
      // Recalcular total desde los items editados
      const nuevoTotal = itemsModal.reduce((s, l) => s + (Number(l.cantidad) || 0) * (Number(l.precio_unit) || 0), 0);
      const patch = {
        tipo_pago:      pedidoEdit.tipo_pago,
        por_cobrar:     pedidoEdit.tipo_pago === "Por Cobrar",
        tipo_documento: pedidoEdit.tipo_documento,
        documento_inmediato: pedidoEdit.tipo_documento !== "sin_documento" && !!pedidoEdit.documento_inmediato,
        observacion:    pedidoEdit.observacion || null,
        es_fine:        !!pedidoEdit.es_fine || !!pedidoEdit.fine_minimarket,
        fine_minimarket: !!pedidoEdit.fine_minimarket,
        monto_total:    nuevoTotal,
      };
      const { error } = await supabase.from("pedidos").update(patch).eq("id", pedidoModal.pedido.id);
      if (error) throw error;

      // Reemplazar items: borrar los viejos e insertar los nuevos
      await supabase.from("pedido_items").delete().eq("pedido_id", pedidoModal.pedido.id);
      const itemsLimpios = itemsModal
        .filter((l) => (Number(l.cantidad) || 0) > 0)
        .map((l) => ({
          pedido_id:   pedidoModal.pedido.id,
          producto_id: l.producto_id || null,
          nombre:      l.nombre || "",
          codigo:      l.codigo || null,
          cantidad:    Number(l.cantidad) || 0,
          precio_unit: Number(l.precio_unit) || 0,
        }));
      if (itemsLimpios.length) await supabase.from("pedido_items").insert(itemsLimpios);

      const pedActualizado = { ...pedidoModal.pedido, ...patch };
      setPedidoModal((prev) => ({ ...prev, pedido: pedActualizado }));
      setPedidosMes((prev) => prev.map((p) => p.id === pedActualizado.id ? pedActualizado : p));
      setOkPed("Pedido e items actualizados.");
    } catch (e) {
      setErrPed(mensajeError(e, "No se pudo guardar."));
    } finally {
      setGuardandoPed(false);
    }
  }

  async function forzarEnvioDT() {
    if (!pedidoModal) return;
    setEnviandoDT(true); setErrPed(""); setOkPed("");
    try {
      const p = pedidoModal.pedido;
      // Traer items del pedido para reenviar
      const { data: itemsRaw } = await supabase
        .from("pedido_items").select("*").eq("pedido_id", p.id);
      const lineas = (itemsRaw || []).map((l) => ({
        ...l,
        subtotal: Math.round((Number(l.cantidad) || 0) * (Number(l.precio_unit) || 0)),
      }));
      const r = await fetch(`${PUENTE_URL}/api/dispatches`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pedido: p, items: lineas }),
      });
      if (!r.ok) throw new Error(`Error ${r.status} al enviar a DT`);
      const data = await r.json();
      const dispatchId = data?.dispatchtrack?.dispatch_id || null;
      await supabase.from("pedidos").update({
        estado_sync: "enviado_dt",
        dt_dispatch_id: dispatchId,
        enviado_at: new Date().toISOString(),
      }).eq("id", p.id);
      const pedActualizado = { ...p, estado_sync: "enviado_dt", dt_dispatch_id: dispatchId };
      setPedidoModal((prev) => ({ ...prev, pedido: pedActualizado }));
      setPedidosMes((prev) => prev.map((x) => x.id === p.id ? pedActualizado : x));
      setOkPed("Enviado a DispatchTrack correctamente.");
    } catch (e) {
      setErrPed(mensajeError(e, "No se pudo enviar a DispatchTrack."));
    } finally {
      setEnviandoDT(false);
    }
  }

  async function cargarCuentasDinero() {
    try {
      const { data } = await supabase.from("cuentas_dinero").select("*").eq("activo", true).order("orden");
      setCuentasDinero(data || []);
      return data || [];
    } catch { return []; }
  }
  function cuentaPorMedio(medio, lista) {
    const tipo = MEDIOS_PAGO.find((m) => m.v === medio)?.tipoCuenta;
    const c = (lista || cuentasDinero).find((x) => x.tipo === tipo);
    return c ? String(c.id) : "";
  }
  async function abrirCobranzas() {
    if (!cuentasDinero.length) cargarCuentasDinero();
    setVista("cobranzas");
    if (cobranzas !== null) return; // ya está cargado en esta sesión; usa "↻ Actualizar" para refrescar
    await cargarCobranzas();
  }
  async function cargarCobranzas() {
    setCargandoCob(true);
    setErrorCob("");
    setOkCob("");
    try {
      // Dos consultas en vez de una sola con .limit(1000) ordenada por
      // gestionado_en: una entrega puede estar "gestionada" (status >= 2)
      // sin tener aún gestionado_en seteado, y al ordenar con nulos al final
      // esas filas quedaban fuera del límite y desaparecían de Cobranzas aun
      // cuando en DispatchTrack sí figuraban como no pagadas (caso AQ-00526).
      const [{ data: conFecha, error: e1 }, { data: sinFecha, error: e2 }] = await Promise.all([
        traerTodo(() => supabase
          .from("dt_entregas")
          .select("*")
          .not("gestionado_en", "is", null)
          .order("gestionado_en", { ascending: false })
          .order("dispatch_id", { ascending: false })),
        traerTodo(() => supabase
          .from("dt_entregas")
          .select("*")
          .is("gestionado_en", null)
          .order("dispatch_id", { ascending: false })),
      ]);
      if (e1) throw e1;
      if (e2) throw e2;
      const ents = [...(conFecha || []), ...(sinFecha || [])];
      const gestionadas = ents.filter((e) => !!e.gestionado_en || Number(e.status) >= 2);
      const pagoNo = gestionadas.filter((e) => esPagoNo(e));
      const guias = [...new Set(pagoNo.map((e) => e.guide).filter(Boolean))];
      let peds = [];
      if (guias.length) {
        const CH = 200;
        const lotes = [];
        for (let i = 0; i < guias.length; i += CH) lotes.push(guias.slice(i, i + CH));
        const resultados = await Promise.all(
          lotes.map((lote) => supabase.from("pedidos").select("*").in("numero_guia", lote))
        );
        resultados.forEach(({ data: pp }) => { peds = peds.concat(pp || []); });
      }
      const mapEnt = {};
      pagoNo.forEach((e) => { if (e.guide) mapEnt[e.guide] = e; });
      // Los pedidos con plan prepago no se cobran aparte (los cubre la factura del plan).
      // Facturas de planes prepago: se cobran como un ítem propio (Pagado / No pagado),
      // guardado en planes_contratados.
      const { data: planesFac, error: ePl } = await supabase
        .from("planes_contratados")
        .select("id, cliente_id, plan_codigo, nro_factura, fecha_factura, factura_monto, factura_url, created_at, estado, cobro_cobrado, cobro_fecha_pago, cobro_medio_pago, cobro_cuenta_id, cobro_respaldo_path, cobro_at, cobro_por")
        .eq("tipo", "prepago")
        .not("nro_factura", "is", null)
        .gt("factura_monto", 0);
      if (ePl) throw ePl;
      const itemsPlan = (planesFac || [])
        .filter((pl) => pl.estado !== "anulado")
        .map((pl) => ({
          pedido: {
            id: pl.id, es_plan: true, cliente_id: pl.cliente_id,
            numero_guia: `Factura N° ${pl.nro_factura} · Plan ${pl.plan_codigo || "prepago"}`,
            monto_total: Number(pl.factura_monto) || 0,
            tipo_documento: "factura", numero_documento_emitido: pl.nro_factura, factura_url: pl.factura_url,
            cobro_cobrado: !!pl.cobro_cobrado, cobro_abonado: 0, cobro_incobrable: false, cobro_pago_grupo_id: null,
            cobro_fecha_pago: pl.cobro_fecha_pago, cobro_medio_pago: pl.cobro_medio_pago, cobro_cuenta_id: pl.cobro_cuenta_id,
            cobro_respaldo_path: pl.cobro_respaldo_path, cobro_at: pl.cobro_at, cobro_por: pl.cobro_por,
          },
          entrega: { gestionado_en: pl.fecha_factura ? pl.fecha_factura + "T12:00:00-03:00" : pl.created_at },
        }));
      const lista = peds
        .filter((p) => !p.consume_plan)
        .map((p) => ({ pedido: p, entrega: mapEnt[p.numero_guia] || null }))
        .concat(itemsPlan)
        .sort((a, b) => new Date(b.entrega?.gestionado_en || 0) - new Date(a.entrega?.gestionado_en || 0));
      setCobranzas(lista);
    } catch (e) {
      setErrorCob(mensajeError(e, "No se pudo cargar la gestión de cobro."));
      setCobranzas([]);
    } finally {
      setCargandoCob(false);
    }
  }

  function actualizarCobranzaLocal(id, patch) {
    setCobranzas((prev) => (prev ? prev.map((x) => (x.pedido.id === id ? { ...x, pedido: { ...x.pedido, ...patch } } : x)) : prev));
    setPedidosMes((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    setPedidoModal((prev) => (prev && prev.pedido.id === id ? { ...prev, pedido: { ...prev.pedido, ...patch } } : prev));
  }

  // Ítems de cobro: pedidos normales o facturas de plan prepago (planes_contratados).
  const tablaCobro = (p) => (p?.es_plan ? "planes_contratados" : "pedidos");
  const colMovCobro = (p) => (p?.es_plan ? "plan_contratado_id" : "pedido_id");
  const refCobro = (p) => (p?.es_plan ? `plan-F${p.numero_documento_emitido || p.id}` : (p.numero_guia || p.id));
  async function verFacturaPlanCobro(p) {
    try {
      if (!p.factura_url) throw new Error("La factura del plan no tiene PDF cargado.");
      const { data, error } = await supabase.storage.from("documentos-facturas").createSignedUrl(p.factura_url, 60);
      if (error) throw error;
      window.open(data.signedUrl, "_blank");
    } catch (e) {
      alert("No se pudo abrir la factura: " + mensajeError(e, "error desconocido"));
    }
  }

  // ── Pago anticipado (Facturas) ──
  // Cliente que paga la factura antes de que se despache el pedido. Cobranzas
  // solo lista pedidos ya cerrados en DispatchTrack, así que el pago se registra
  // desde Facturas con el mismo flujo contable (cobros_movimientos con fecha
  // real, medio, cuenta y comprobante). Al despacharse, el pedido ya aparece
  // Pagado en Cobranzas y no recibe avisos de vencimiento ni mora.
  const pedidoDeFactura = (f) => ({
    id: f.pedidoId,
    numero_guia: f.numero_guia,
    cliente_id: f.cliente_id,
    monto_total: f.anticipada ? (f.monto_total || f.monto) : (f.monto || f.monto_total),
    tipo_documento: "factura",
    numero_documento_emitido: f.numero_documento_emitido || null,
  });
  function abrirPagoAnticipado(f) {
    setCobroRespaldoPedido(f.pedidoId);
    setCobroRespaldoArchivo(null);
    setCobroFechaPago(hoyCL());
    setCobroMedio("transferencia");
    setCobroCuenta(cuentaPorMedio("transferencia"));
    if (!cuentasDinero.length) cargarCuentasDinero().then((l) => setCobroCuenta(cuentaPorMedio("transferencia", l)));
    setErrorCob(""); setOkCob("");
  }
  function renderPagoAnticipado(f, todas) {
    if ((!f.anticipada && !todas) || !f.pedidoId || f.cobro_incobrable || f.consume_plan) return null;
    if (f.cobro_cobrado) {
      return (
        <div className="aq-mini" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "2px 0 6px" }}>
          <span className="aq-badge ok">{f.anticipada ? "Pagada anticipada" : "Pagada"}{f.cobro_fecha_pago ? " · " + fechaCLTexto(f.cobro_fecha_pago) : ""}</span>
          {f.cobro_medio_pago && <span className="aq-muted">{medioPagoLabel(f.cobro_medio_pago)}</span>}
          {f.cobro_respaldo_path
            ? <button className="aq-link" onClick={() => verRespaldoCobro(f.cobro_respaldo_path)}>Ver comprobante</button>
            : <span className="aq-badge warn">Sin comprobante</span>}
          {f.anticipada && <span className="aq-muted">Pendiente de despacho</span>}
        </div>
      );
    }
    if (cobroRespaldoPedido !== f.pedidoId) {
      return (
        <div style={{ margin: "2px 0 6px" }}>
          <button className="aq-link" onClick={() => abrirPagoAnticipado(f)}>💳 {f.anticipada ? "Registrar pago anticipado" : "Registrar pago"}</button>
        </div>
      );
    }
    const enProceso = guardandoCob === f.pedidoId;
    return (
      <div className="aq-fact-acciones" style={{ margin: "4px 0 8px" }}>
        <label className="aq-fecha-pago">
          <span>Fecha real del pago</span>
          <input type="date" value={cobroFechaPago} max={hoyCL()} onChange={(e) => setCobroFechaPago(e.target.value)} />
        </label>
        <label className="aq-fecha-pago">
          <span>Medio</span>
          <select value={cobroMedio} onChange={(e) => { setCobroMedio(e.target.value); const c = cuentaPorMedio(e.target.value); if (c) setCobroCuenta(c); }}>
            {MEDIOS_PAGO.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
          </select>
        </label>
        <label className="aq-fecha-pago">
          <span>Entró a</span>
          <select value={cobroCuenta} onChange={(e) => setCobroCuenta(e.target.value)}>
            <option value="">— Cuenta —</option>
            {cuentasDinero.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </label>
        <span className="aq-mini aq-muted">Comprobante:</span>
        <input type="file" accept="image/*,application/pdf" title="Comprobante de pago (recomendado)" onChange={(e) => setCobroRespaldoArchivo(e.target.files?.[0] || null)} />
        <button className="aq-btn-sec" disabled={enProceso || !cobroFechaPago || !cobroMedio || !cobroCuenta} onClick={() => marcarCobradoConRespaldo(pedidoDeFactura(f), cobroRespaldoArchivo, cobroFechaPago, cobroMedio, cobroCuenta)}>
          {enProceso ? "Guardando…" : `Confirmar pago ${CLP(pedidoDeFactura(f).monto_total)}`}
        </button>
        <button className="aq-link" onClick={() => { setCobroRespaldoPedido(null); setCobroRespaldoArchivo(null); }}>Cancelar</button>
      </div>
    );
  }

  // Marca/desmarca Cobrado o Recuperado (estados independientes).
  async function marcarCobroCampo(pedido, campo) {
    // Al marcar "Cobrado" abrimos el panel de respaldo (comprobante opcional)
    // en vez de guardar directo — misma lógica de respaldos que Pagos a
    // proveedor / Facturas por emitir. Desmarcar sigue siendo directo.
    if (campo === "cobro_cobrado" && !pedido.cobro_cobrado) {
      setCobroRespaldoPedido(pedido.id);
      setCobroRespaldoArchivo(null);
      setCobroFechaPago(hoyCL());
      setCobroMedio("transferencia");
      setCobroCuenta(cuentaPorMedio("transferencia"));
      if (!cuentasDinero.length) cargarCuentasDinero().then((l) => setCobroCuenta(cuentaPorMedio("transferencia", l)));
      setErrorCob("");
      return;
    }
    let motivoAnulacion = "";
    if (campo === "cobro_cobrado" && pedido.cobro_cobrado) {
      const hermanos = pedido.cobro_pago_grupo_id ? (cobranzas || []).map((x) => x.pedido).filter((x) => x.cobro_pago_grupo_id === pedido.cobro_pago_grupo_id) : [];
      const extraGrupo = hermanos.length > 1 ? `\n\nEste pedido es parte de un PAGO CONSOLIDADO (${hermanos.map((x) => x.numero_guia).join(", ")}). Se anulará el pago completo y TODOS esos pedidos quedarán como No pagado.` : "";
      const m = window.prompt(`¿Dejar ${pedido.numero_guia || "este pedido"} como NO pagado?\n\nEl pago registrado no se borra: queda ANULADO en el historial de movimientos.${extraGrupo}\nIndica el motivo:`, "");
      if (m === null) return;
      motivoAnulacion = m.trim() || "Sin motivo indicado";
    }
    setGuardandoCob(pedido.id);
    setErrorCob("");
    setOkCob("");
    try {
      const nuevo = !pedido[campo];
      const patch = { [campo]: nuevo, cobro_at: new Date().toISOString(), cobro_por: perfilNombre || null };
      if (campo === "cobro_cobrado" && !nuevo) {
        patch.cobro_respaldo_path = null; patch.cobro_fecha_pago = null;
        patch.cobro_medio_pago = null; patch.cobro_cuenta_id = null;
        const grupo = pedido.cobro_pago_grupo_id || null;
        if (!pedido.es_plan) patch.cobro_pago_grupo_id = null;
        const qAn = supabase.from("cobros_movimientos")
          .update({ anulado: true, anulado_por: perfilNombre || null, anulado_en: new Date().toISOString(), motivo_anulacion: motivoAnulacion });
        const { error: eAn } = grupo ? await qAn.eq("pago_grupo_id", grupo).eq("anulado", false) : await qAn.eq(colMovCobro(pedido), pedido.id).eq("anulado", false);
        if (eAn) throw eAn;
        if (grupo) {
          const { data: afect, error: eG } = await supabase.from("pedidos").update(patch).eq("cobro_pago_grupo_id", grupo).select("id");
          if (eG) throw eG;
          (afect || []).forEach((x) => actualizarCobranzaLocal(x.id, patch));
          setOkCob(`Pago consolidado anulado: ${(afect || []).length} pedido(s) quedaron No pagado.`);
          return;
        }
      }
      const { error } = await supabase.from(tablaCobro(pedido)).update(patch).eq("id", pedido.id);
      if (error) throw error;
      actualizarCobranzaLocal(pedido.id, patch);
      setOkCob(`${pedido.numero_guia || ""}: ${campo === "cobro_cobrado" ? (nuevo ? "marcado Pagado" : "marcado No pagado") : (nuevo ? "Recuperado marcado" : "Recuperado desmarcado")}.`);
    } catch (e) {
      setErrorCob(mensajeError(e, "No se pudo actualizar."));
    } finally {
      setGuardandoCob("");
    }
  }
  // Confirma el cobro, subiendo opcionalmente el comprobante (transferencia,
  // voucher, etc.) a un bucket privado. Permite guardar sin adjuntar archivo.
  async function marcarCobradoConRespaldo(pedido, archivo, fechaPago, medio, cuentaId) {
    const fechaReal = fechaPago || hoyCL();
    if (!medio) { setErrorCob("Indica el medio de pago."); return; }
    if (!cuentaId) { setErrorCob("Indica la cuenta donde entró el dinero."); return; }
    const cuentaNom = cuentasDinero.find((c) => String(c.id) === String(cuentaId))?.nombre || "";
    if (fechaReal > hoyCL()) { setErrorCob("La fecha del pago no puede ser futura."); return; }
    // Confirmación antes de marcar Pagado (evita marcas por error), más
    // enfática si no se adjunta comprobante.
    const nombreCli = clientePorId[pedido.cliente_id]?.nombre || "";
    const resumen = `${pedido.numero_guia || "Pedido"}${nombreCli ? " · " + nombreCli : ""}\nMonto: ${CLP(Number(pedido.monto_total) || 0)}\nFecha del pago: ${fechaCLTexto(fechaReal)}\nMedio: ${medioPagoLabel(medio)} → ${cuentaNom}`;
    const ok = archivo
      ? window.confirm(`¿Confirmas que este pedido está PAGADO?\n\n${resumen}\nComprobante: ${archivo.name}`)
      : window.confirm(`⚠ Vas a marcar este pedido como PAGADO SIN COMPROBANTE.\n\n${resumen}\n\nSolo confírmalo si verificaste el pago (transferencia recibida, efectivo, etc.). Si tienes el comprobante, cancela y adjúntalo.\n\n¿Marcar como pagado sin respaldo?`);
    if (!ok) return;
    setGuardandoCob(pedido.id);
    setErrorCob(""); setOkCob("");
    try {
      let path = null;
      if (archivo) {
        const ext = (archivo.name.split(".").pop() || "jpg").toLowerCase();
        path = `${refCobro(pedido)}-${Date.now()}.${ext}`;
        const up = await supabase.storage
          .from("respaldos-cobro")
          .upload(path, archivo, { upsert: false, contentType: archivo.type || "application/octet-stream" });
        if (up.error) throw up.error;
      }
      // Movimiento de cobro (registro contable). Va primero: si falla, no se marca.
      const { data: mov, error: eMov } = await supabase.from("cobros_movimientos").insert({
        pedido_id: pedido.es_plan ? null : pedido.id,
        plan_contratado_id: pedido.es_plan ? pedido.id : null,
        numero_guia: pedido.es_plan ? null : (pedido.numero_guia || null),
        cliente_id: pedido.cliente_id || null,
        monto: Number(pedido.monto_total) || 0,
        fecha_pago: fechaReal,
        medio_pago: medio,
        cuenta_id: Number(cuentaId),
        documento_tipo: pedido.tipo_documento || null,
        documento_numero: pedido.numero_documento_emitido || null,
        respaldo_path: path,
        registrado_por: perfilNombre || null,
      }).select("id").single();
      if (eMov) throw eMov;
      const patch = {
        cobro_cobrado: true,
        cobro_fecha_pago: fechaReal,
        cobro_medio_pago: medio,
        cobro_cuenta_id: Number(cuentaId),
        cobro_at: new Date().toISOString(),
        cobro_por: perfilNombre || null,
        ...(path ? { cobro_respaldo_path: path } : {}),
      };
      const { error } = await supabase.from(tablaCobro(pedido)).update(patch).eq("id", pedido.id);
      if (error) {
        await supabase.from("cobros_movimientos")
          .update({ anulado: true, anulado_en: new Date().toISOString(), motivo_anulacion: "Error al marcar el pedido como pagado" })
          .eq("id", mov.id);
        throw error;
      }
      actualizarCobranzaLocal(pedido.id, patch);
      // Si el pedido aún no se entrega, DispatchTrack pasa a mostrar "NO COBRAR · Pagado"
      // al chofer (best-effort: si la entrega ya se cerró, DT lo rechaza y no pasa nada).
      if (!pedido.es_plan && pedido.numero_guia) {
        fetch(`${PUENTE_URL}/api/dispatches/cobro`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ numero_guia: pedido.numero_guia }),
        }).catch(() => {});
      }
      // Pago anticipado registrado desde Facturas: refleja el estado en esa lista.
      setFacturasPend((prev) => (prev ? prev.map((f) => (f.pedidoId === pedido.id ? { ...f, ...patch } : f)) : prev));
      setOkCob(`${pedido.numero_guia || ""}: marcado Pagado (pagó el ${fechaCLTexto(fechaReal)})${archivo ? " con comprobante adjunto" : " · sin comprobante"}.`);
      setCobroRespaldoPedido(null);
      setCobroRespaldoArchivo(null);
    } catch (e) {
      setErrorCob(mensajeError(e, "No se pudo actualizar."));
    } finally {
      setGuardandoCob("");
    }
  }
  // ── Pago consolidado ──
  // Varios pedidos del mismo cliente pagados con UNA sola transferencia
  // (normalmente porque se facturaron juntos). Se registra como un solo pago:
  // un comprobante, una fecha, un medio y una cuenta; en cobros_movimientos
  // queda una línea por pedido (para no romper anulaciones ni reportes) unidas
  // por el mismo pago_grupo_id y con el total del pago.
  function abrirPagoGrupal(g) {
    const sel = {};
    g.orders.forEach(({ pedido: p }) => { if (!p.es_plan && !p.cobro_cobrado && !p.cobro_incobrable) sel[p.id] = true; });
    const docs = [...new Set(g.orders.map(({ pedido: p }) => p.numero_documento_emitido).filter(Boolean))];
    setPagoGrupal({
      clienteId: g.clienteId, sel, fecha: hoyCL(), medio: "transferencia",
      cuenta: cuentaPorMedio("transferencia"), archivo: null, docNumero: docs.length === 1 ? String(docs[0]) : "",
    });
    if (!cuentasDinero.length) cargarCuentasDinero().then((l) => setPagoGrupal((prev) => prev ? { ...prev, cuenta: cuentaPorMedio(prev.medio, l) } : prev));
    setCobroRespaldoPedido(null);
    setErrorCob(""); setOkCob("");
  }
  async function confirmarPagoGrupal(g) {
    const pg = pagoGrupal;
    if (!pg) return;
    const peds = g.orders.map((o) => o.pedido).filter((p) => !p.es_plan && pg.sel[p.id] && !p.cobro_cobrado && !p.cobro_incobrable);
    if (peds.length < 2) { setErrorCob("Selecciona al menos 2 pedidos para el pago consolidado (para uno solo usa Marcar pagado)."); return; }
    if (!pg.medio) { setErrorCob("Indica el medio de pago."); return; }
    if (!pg.cuenta) { setErrorCob("Indica la cuenta donde entró el dinero."); return; }
    const fechaReal = pg.fecha || hoyCL();
    if (fechaReal > hoyCL()) { setErrorCob("La fecha del pago no puede ser futura."); return; }
    const total = peds.reduce((s, p) => s + (Number(p.monto_total) || 0), 0);
    const cuentaNom = cuentasDinero.find((c) => String(c.id) === String(pg.cuenta))?.nombre || "";
    const nombreCli = clientePorId[g.clienteId]?.nombre || "";
    const resumen = `${nombreCli}\nPedidos (${peds.length}): ${peds.map((p) => p.numero_guia || "—").join(", ")}\nTotal: ${CLP(total)}${pg.docNumero ? "\nFactura N° " + pg.docNumero : ""}\nFecha del pago: ${fechaCLTexto(fechaReal)}\nMedio: ${medioPagoLabel(pg.medio)} → ${cuentaNom}`;
    const ok = pg.archivo
      ? window.confirm(`¿Registrar UN SOLO PAGO por estos pedidos?\n\n${resumen}\nComprobante: ${pg.archivo.name}`)
      : window.confirm(`⚠ Vas a registrar un pago consolidado SIN COMPROBANTE.\n\n${resumen}\n\nSolo confírmalo si verificaste la transferencia. ¿Continuar sin respaldo?`);
    if (!ok) return;
    setGuardandoCob("grupo-" + g.clienteId);
    setErrorCob(""); setOkCob("");
    const grupoId = (crypto?.randomUUID && crypto.randomUUID()) || ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) => (c ^ (Math.random() * 16) >> (c / 4)).toString(16));
    try {
      let path = null;
      if (pg.archivo) {
        const ext = (pg.archivo.name.split(".").pop() || "jpg").toLowerCase();
        path = `pago-${grupoId}-${Date.now()}.${ext}`;
        const up = await supabase.storage.from("respaldos-cobro")
          .upload(path, pg.archivo, { upsert: false, contentType: pg.archivo.type || "application/octet-stream" });
        if (up.error) throw up.error;
      }
      const filas = peds.map((p) => ({
        pedido_id: p.id,
        numero_guia: p.numero_guia || null,
        cliente_id: p.cliente_id || null,
        monto: Number(p.monto_total) || 0,
        fecha_pago: fechaReal,
        medio_pago: pg.medio,
        cuenta_id: Number(pg.cuenta),
        documento_tipo: p.tipo_documento || (pg.docNumero ? "factura" : null),
        documento_numero: pg.docNumero || p.numero_documento_emitido || null,
        respaldo_path: path,
        registrado_por: perfilNombre || null,
        pago_grupo_id: grupoId,
        pago_grupo_total: total,
        pago_grupo_n: peds.length,
      }));
      const { error: eMov } = await supabase.from("cobros_movimientos").insert(filas);
      if (eMov) throw eMov;
      const patch = {
        cobro_cobrado: true,
        cobro_fecha_pago: fechaReal,
        cobro_medio_pago: pg.medio,
        cobro_cuenta_id: Number(pg.cuenta),
        cobro_at: new Date().toISOString(),
        cobro_por: perfilNombre || null,
        cobro_pago_grupo_id: grupoId,
        ...(path ? { cobro_respaldo_path: path } : {}),
      };
      const ids = peds.map((p) => p.id);
      const { error } = await supabase.from("pedidos").update(patch).in("id", ids);
      if (error) {
        await supabase.from("cobros_movimientos")
          .update({ anulado: true, anulado_en: new Date().toISOString(), motivo_anulacion: "Error al marcar los pedidos del pago consolidado" })
          .eq("pago_grupo_id", grupoId);
        throw error;
      }
      ids.forEach((id) => actualizarCobranzaLocal(id, patch));
      setOkCob(`Pago consolidado registrado: ${peds.length} pedidos · ${CLP(total)} (pagó el ${fechaCLTexto(fechaReal)})${path ? " con comprobante" : " · sin comprobante"}.`);
      setPagoGrupal(null);
    } catch (e) {
      setErrorCob(mensajeError(e, "No se pudo registrar el pago consolidado."));
    } finally {
      setGuardandoCob("");
    }
  }
  // Corrige la fecha REAL de pago de un cobro ya marcado (p. ej. el cliente
  // pagó antes de la entrega y se registró días después).
  async function guardarFechaPagoCobro(pedido, fecha) {
    if (!fecha) return;
    if (fecha > hoyCL()) { setErrorCob("La fecha del pago no puede ser futura."); return; }
    setGuardandoCob(pedido.id);
    setErrorCob(""); setOkCob("");
    try {
      const patch = { cobro_fecha_pago: fecha };
      const grupo = pedido.cobro_pago_grupo_id || null;
      if (grupo) {
        const { data: afect, error } = await supabase.from("pedidos").update(patch).eq("cobro_pago_grupo_id", grupo).select("id");
        if (error) throw error;
        await supabase.from("cobros_movimientos").update({ fecha_pago: fecha }).eq("pago_grupo_id", grupo).eq("anulado", false);
        (afect || []).forEach((x) => actualizarCobranzaLocal(x.id, patch));
      } else {
        const { error } = await supabase.from(tablaCobro(pedido)).update(patch).eq("id", pedido.id);
        if (error) throw error;
        await supabase.from("cobros_movimientos").update({ fecha_pago: fecha }).eq(colMovCobro(pedido), pedido.id).eq("anulado", false);
        actualizarCobranzaLocal(pedido.id, patch);
      }
      setFechaPagoEdit((prev) => { const n = { ...prev }; delete n[pedido.id]; return n; });
      setOkCob(`${pedido.numero_guia || ""}: fecha de pago actualizada al ${fechaCLTexto(fecha)}.`);
    } catch (e) {
      setErrorCob(mensajeError(e, "No se pudo actualizar la fecha de pago."));
    } finally {
      setGuardandoCob("");
    }
  }
  // Adjunta el comprobante a un pago ya registrado sin respaldo.
  async function adjuntarComprobanteCobro(pedido, archivo) {
    if (!archivo) { setErrorCob("Selecciona el archivo del comprobante."); return; }
    setGuardandoCob(pedido.id);
    setErrorCob(""); setOkCob("");
    try {
      const ext = (archivo.name.split(".").pop() || "jpg").toLowerCase();
      const path = `${refCobro(pedido)}-${Date.now()}.${ext}`;
      const up = await supabase.storage.from("respaldos-cobro")
        .upload(path, archivo, { upsert: false, contentType: archivo.type || "application/octet-stream" });
      if (up.error) throw up.error;
      const patch = { cobro_respaldo_path: path };
      const grupo = pedido.cobro_pago_grupo_id || null;
      if (grupo) {
        const { data: afect, error } = await supabase.from("pedidos").update(patch).eq("cobro_pago_grupo_id", grupo).select("id");
        if (error) throw error;
        await supabase.from("cobros_movimientos").update({ respaldo_path: path }).eq("pago_grupo_id", grupo).eq("anulado", false);
        (afect || []).forEach((x) => actualizarCobranzaLocal(x.id, patch));
      } else {
        const { error } = await supabase.from(tablaCobro(pedido)).update(patch).eq("id", pedido.id);
        if (error) throw error;
        await supabase.from("cobros_movimientos").update({ respaldo_path: path }).eq(colMovCobro(pedido), pedido.id).eq("anulado", false);
        actualizarCobranzaLocal(pedido.id, patch);
      }
      setAdjuntoPedido(null); setAdjuntoArchivo(null);
      setOkCob(`${pedido.numero_guia || ""}: comprobante adjuntado.`);
    } catch (e) {
      setErrorCob(mensajeError(e, "No se pudo adjuntar el comprobante."));
    } finally {
      setGuardandoCob("");
    }
  }

  // Exporta los movimientos de cobro del mes (formato fijo, base para el ERP contable).
  async function exportarMovimientosCobro(mes) {
    if (!mes) return;
    setExportandoCob(true); setErrorCob("");
    try {
      const [y, m] = mes.split("-").map(Number);
      const desde = `${mes}-01`;
      const hasta = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
      const [{ data: movs, error }, cuentas] = await Promise.all([
        supabase.from("cobros_movimientos").select("*").gte("fecha_pago", desde).lt("fecha_pago", hasta).order("fecha_pago").order("registrado_en"),
        cuentasDinero.length ? Promise.resolve(cuentasDinero) : cargarCuentasDinero(),
      ]);
      if (error) throw error;
      const cuentaNom = (id) => (cuentas || []).find((c) => c.id === id)?.nombre || "";
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Movimientos cobro");
      ws.getCell("A1").value = `Aquatrisq · Movimientos de cobro · ${mes}`;
      ws.getCell("A1").font = { name: "Arial", bold: true, size: 12 };
      const cols = ["ID movimiento", "Fecha pago", "Guía", "Cliente", "RUT", "Monto ($)", "Medio de pago", "Cuenta destino", "Tipo documento", "N° documento", "Comprobante", "Estado", "Registrado por", "Registrado en", "Motivo anulación", "Pago consolidado"];
      ws.getRow(3).values = cols;
      ws.getRow(3).font = { name: "Arial", bold: true, size: 10, color: { argb: "FFFFFFFF" } };
      ws.getRow(3).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F6FB2" } };
      [38, 12, 11, 30, 13, 12, 20, 22, 14, 13, 12, 10, 24, 18, 26, 34].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
      (movs || []).forEach((mv, i) => {
        const cli = clientePorId[mv.cliente_id];
        const r = ws.getRow(4 + i);
        r.values = [
          mv.id, fechaCLTexto(mv.fecha_pago), mv.numero_guia || "", cli?.nombre || "", cli?.rut || "",
          Number(mv.monto) || 0, medioPagoLabel(mv.medio_pago), cuentaNom(mv.cuenta_id),
          mv.documento_tipo || "", mv.documento_numero || "", mv.respaldo_path ? "Sí" : "No",
          mv.anulado ? "Anulado" : "Vigente", mv.registrado_por || "",
          mv.registrado_en ? new Date(mv.registrado_en).toLocaleString("es-CL") : "", mv.motivo_anulacion || "",
          mv.pago_grupo_id ? `Sí · ${mv.pago_grupo_n || "?"} pedidos · total ${CLP(Number(mv.pago_grupo_total) || 0)} · ${String(mv.pago_grupo_id).slice(0, 8)}` : "",
        ];
        r.font = { name: "Arial", size: 10, ...(mv.anulado ? { color: { argb: "FF999999" }, strike: true } : {}) };
      });
      ws.getColumn(6).numFmt = '"$"#,##0';
      const n = (movs || []).length;
      if (n) {
        const t = 4 + n;
        ws.getCell(t, 5).value = "Total vigente";
        ws.getCell(t, 6).value = { formula: `SUMIF(L4:L${t - 1},"Vigente",F4:F${t - 1})` };
        ws.getRow(t).font = { name: "Arial", bold: true, size: 10 };
      } else {
        ws.getCell("A4").value = "Sin movimientos en el mes.";
      }
      ws.views = [{ state: "frozen", ySplit: 3 }];
      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `Aquatrisq_movimientos_cobro_${mes}.xlsx`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) {
      setErrorCob(mensajeError(e, "No se pudo exportar los movimientos."));
    } finally {
      setExportandoCob(false);
    }
  }
  async function verRespaldoCobro(path) {
    try {
      const { data, error } = await supabase.storage.from("respaldos-cobro").createSignedUrl(path, 60);
      if (error) throw error;
      window.open(data.signedUrl, "_blank");
    } catch (e) {
      alert("No se pudo abrir el comprobante: " + mensajeError(e, "error desconocido"));
    }
  }

  // Decisión gerencial: declara incobrable toda la deuda pendiente del cliente,
  // lo saca de la estadística de cobranza y lo deja en la lista negra (bloqueado, no se atiende).
  async function declararIncobrable(clienteId, orders, motivoTxt) {
    const cli = clientePorId[clienteId];
    if (!cli) { setErrorCob("No se encontró el cliente."); return; }
    const pend = orders.filter((o) => !o.pedido.es_plan && !o.pedido.cobro_cobrado && !o.pedido.cobro_incobrable);
    setGuardandoCob("incob-" + clienteId);
    setErrorCob(""); setOkCob("");
    try {
      const ahora = new Date().toISOString();
      const motivo = (motivoTxt || "").trim() || "Deuda declarada incobrable por decisión gerencial";
      const ppatch = { cobro_incobrable: true, incobrable_at: ahora, incobrable_por: perfilNombre || null, incobrable_motivo: motivo };
      const ids = pend.map((o) => o.pedido.id);
      if (ids.length) {
        const { error } = await supabase.from("pedidos").update(ppatch).in("id", ids);
        if (error) throw error;
      }
      const guias = pend.map((o) => o.pedido.numero_guia).filter(Boolean);
      const cpatch = {
        lista_negra: true, lista_negra_at: ahora, lista_negra_por: perfilNombre || null,
        lista_negra_motivo: motivo + (guias.length ? " (guía(s) " + guias.join(", ") + ")" : ""),
        bloqueado: true, bloqueado_at: cli.bloqueado_at || ahora, bloqueado_por: perfilNombre || cli.bloqueado_por || null,
        motivo_bloqueo: "Lista negra · deuda incobrable" + (guias.length ? " (guía(s) " + guias.join(", ") + ")" : ""),
      };
      const { error: eCli } = await supabase.from("clientes").update(cpatch).eq("id", clienteId);
      if (eCli) throw eCli;
      ids.forEach((id) => actualizarCobranzaLocal(id, ppatch));
      setClientes((prev) => prev.map((c) => (c.id === clienteId ? { ...c, ...cpatch } : c)));
      if (cliente && cliente.id === clienteId) setCliente((prev) => ({ ...prev, ...cpatch }));
      setIncobPanel(null); setIncobMotivo("");
      setOkCob(`⛔ ${cli.nombre} quedó en la lista negra. ${ids.length} pedido(s) declarado(s) incobrable(s) y fuera de la estadística de cobranza.`);
    } catch (e) {
      setErrorCob(mensajeError(e, "No se pudo declarar incobrable."));
    } finally {
      setGuardandoCob("");
    }
  }
  // Revierte la lista negra (por si se declaró por error). El cliente queda bloqueado
  // hasta que se desbloquee a mano en el mantenedor.
  async function quitarListaNegra(clienteId, orders) {
    const cli = clientePorId[clienteId];
    if (!cli) return;
    setGuardandoCob("incob-" + clienteId);
    setErrorCob(""); setOkCob("");
    try {
      const ppatch = { cobro_incobrable: false, incobrable_at: null, incobrable_por: null, incobrable_motivo: null };
      const ids = orders.filter((o) => o.pedido.cobro_incobrable).map((o) => o.pedido.id);
      if (ids.length) {
        const { error } = await supabase.from("pedidos").update(ppatch).in("id", ids);
        if (error) throw error;
      }
      const cpatch = { lista_negra: false, lista_negra_at: null, lista_negra_por: null, lista_negra_motivo: null };
      const { error: eCli } = await supabase.from("clientes").update(cpatch).eq("id", clienteId);
      if (eCli) throw eCli;
      ids.forEach((id) => actualizarCobranzaLocal(id, ppatch));
      setClientes((prev) => prev.map((c) => (c.id === clienteId ? { ...c, ...cpatch } : c)));
      if (cliente && cliente.id === clienteId) setCliente((prev) => ({ ...prev, ...cpatch }));
      setOkCob(`${cli.nombre} salió de la lista negra; su deuda vuelve a Pendientes. Sigue bloqueado hasta que se desbloquee en el mantenedor.`);
    } catch (e) {
      setErrorCob(mensajeError(e, "No se pudo quitar de la lista negra."));
    } finally {
      setGuardandoCob("");
    }
  }

  // Registra un intento de cobro. Más de 3 intentos sin cobrar → bloquea al cliente.
  async function registrarIntento(pedido) {
    setGuardandoCob(pedido.id);
    setErrorCob("");
    setOkCob("");
    try {
      const intentos = (Number(pedido.cobro_intentos) || 0) + 1;
      const patch = { cobro_intentos: intentos, cobro_at: new Date().toISOString(), cobro_por: perfilNombre || null };
      const { error } = await supabase.from("pedidos").update(patch).eq("id", pedido.id);
      if (error) throw error;
      actualizarCobranzaLocal(pedido.id, patch);
      setOkCob(`${pedido.numero_guia || ""}: intento de cobro registrado (${intentos}).`);

      if (intentos > 3 && !pedido.cobro_cobrado) {
        const cli = clientePorId[pedido.cliente_id];
        if (cli && !cli.bloqueado) {
          const motivo = `Deuda pendiente: ${intentos} intentos de cobro sin éxito (guía ${pedido.numero_guia || ""})`;
          const bpatch = { bloqueado: true, motivo_bloqueo: motivo, bloqueado_por: perfilNombre || null, bloqueado_at: new Date().toISOString() };
          const { error: eCli } = await supabase.from("clientes").update(bpatch).eq("id", cli.id);
          if (!eCli) {
            setClientes((prev) => prev.map((c) => (c.id === cli.id ? { ...c, ...bpatch } : c)));
            setOkCob(`⚠ ${cli.nombre} fue bloqueado automáticamente por ${intentos} intentos de cobro sin éxito.`);
          }
        }
      }
    } catch (e) {
      setErrorCob(mensajeError(e, "No se pudo registrar el intento."));
    } finally {
      setGuardandoCob("");
    }
  }

  // Bloque de detalle de entrega (reutilizado en popup). Devuelve JSX o null.
  function renderEntregaDT(entrega) {
    if (!entrega) return <p className="aq-muted">Este pedido aún no tiene retorno de DispatchTrack (no gestionado).</p>;
    const answers = answersFromRaw(entrega);
    const ent = estadoEntregaDT(entrega, null);
    return (
      <div className="aq-hist-pod" style={{ marginTop: 0 }}>
        <strong>Entrega (DispatchTrack)</strong>
        <div>Estado: {ent.label}</div>
        {entrega.gestionado_en && <div>Gestionado: {new Date(entrega.gestionado_en).toLocaleString("es-CL")}</div>}
        {entrega.contact_name && <div>Recibe / domicilio: {entrega.contact_name}</div>}
        {(entrega.bidon_pendiente !== null && entrega.bidon_pendiente !== undefined) && <div>Bidón pendiente: {entrega.bidon_pendiente}</div>}
        {entrega.ruta && <div>Ruta: {entrega.ruta}</div>}
        {(entrega.latitude && entrega.longitude) && (
          <div><a className="aq-link" href={`https://maps.google.com/?q=${entrega.latitude},${entrega.longitude}`} target="_blank" rel="noreferrer">Ver ubicación de entrega</a></div>
        )}
        {answers.length > 0 && (
          <div className="aq-hist-form">
            {answers.map((a, idx) => (
              <div key={idx}><em>{a.name}:</em> {/^https?:\/\//.test(a.val) ? <a className="aq-link" href={a.val} target="_blank" rel="noreferrer">ver archivo</a> : a.val}</div>
            ))}
          </div>
        )}
      </div>
    );
  }

  async function guardarDomicilio() {
    if (!domEdit) return;
    setGuardandoDom(true); setErrDom(""); setOkDom("");
    try {
      const payload = {
        cliente_id:      cliEdit.id,
        identificador_dt: (domEdit.identificador_dt || "").trim() || null,
        etiqueta:        (domEdit.etiqueta || "").trim() || null,
        direccion:       (domEdit.direccion || "").trim() || null,
        comuna:          (domEdit.comuna || "").trim() || null,
        es_principal:    !!domEdit.es_principal,
      };
      if (!payload.identificador_dt) { setErrDom("El identificador (ej: 0215-2) es obligatorio."); return; }
      if (!payload.direccion)        { setErrDom("La dirección es obligatoria."); return; }
      if (domEdit._nuevo) {
        const { error } = await supabase.from("domicilios").insert(payload);
        if (error) throw error;
        setOkDom("Domicilio agregado.");
      } else {
        // Cambio de dirección = mudanza: NO se sobrescribe el domicilio (rompería el
        // histórico de entregas y el contacto en DispatchTrack). Se crea un domicilio
        // nuevo con identificador propio y el anterior queda guardado.
        const orig = todosDomicilios.find((d) => d.id === domEdit.id) || {};
        const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
        const cambioDir = norm(orig.direccion) !== norm(payload.direccion) || norm(orig.comuna) !== norm(payload.comuna);
        const esMudanza = cambioDir && window.confirm(
          "Cambió la dirección.\n\nAceptar: el cliente se cambió de domicilio. Se crea un domicilio NUEVO y el anterior queda guardado (histórico y DispatchTrack intactos).\n\nCancelar: solo es una corrección de la misma dirección (error de tipeo)."
        );
        if (esMudanza) {
          const base = String(orig.identificador_dt || payload.identificador_dt).split("-")[0];
          const sufijos = todosDomicilios
            .map((d) => String(d.identificador_dt || ""))
            .filter((id) => id.split("-")[0] === base)
            .map((id) => parseInt(id.split("-")[1], 10) || 0);
          const nuevoId = base + "-" + (Math.max(0, ...sufijos) + 1);
          const principal = payload.es_principal || !!orig.es_principal;
          const { error: eIns } = await supabase.from("domicilios").insert({ ...payload, identificador_dt: nuevoId, es_principal: principal, activo: true });
          if (eIns) throw eIns;
          // El anterior queda tal cual (dirección original), solo deja de ser principal.
          if (principal && orig.es_principal) {
            const { error: eOld } = await supabase.from("domicilios").update({ es_principal: false }).eq("id", domEdit.id);
            if (eOld) throw eOld;
          }
          setOkDom(`Domicilio nuevo creado (${nuevoId}). El anterior (${orig.identificador_dt}) queda guardado con su dirección.`);
        } else {
          const { error } = await supabase.from("domicilios").update(payload).eq("id", domEdit.id);
          if (error) throw error;
          setOkDom("Domicilio actualizado.");
        }
      }
      // Refresca índice global de domicilios
      const { data: nuevos } = await supabase.from("domicilios").select("*").eq("cliente_id", cliEdit.id);
      setTodosDomicilios((prev) => {
        const sinEste = prev.filter((d) => d.cliente_id !== cliEdit.id);
        return [...sinEste, ...(nuevos || [])];
      });
      setDomEdit(null);
    } catch (e) {
      setErrDom(mensajeError(e, "No se pudo guardar el domicilio."));
    } finally {
      setGuardandoDom(false);
    }
  }

  async function guardarCliente() {
    if (!cliEdit) return;
    const nombre = (cliEdit.nombre || "").trim();
    if (!nombre) { setOkCli("Error: el nombre es obligatorio."); return; }
    const email = (cliEdit.email || "").trim();
    if (email && !emailValido(email)) { setOkCli("Error: el email no tiene un formato válido."); return; }
    if (cliEdit.lista_negra && !cliEdit.bloqueado) { setOkCli("Error: el cliente está en la lista negra (incobrable). Para desbloquearlo primero hay que sacarlo de la lista negra en Cobranzas."); return; }
    setGuardandoCli(true);
    setOkCli("");
    try {
      const patch = {
        nombre,
        rut: (cliEdit.rut || "").trim() || null,
        codigo_cliente: (cliEdit.codigo_cliente || "").trim() || null,
        telefono: (cliEdit.telefono || "").trim() || null,
        email: email || null,
        email_status: email ? "ok" : (cliEdit.email_status || null),
        es_empresa: !!cliEdit.es_empresa,
        razon_social: cliEdit.es_empresa ? ((cliEdit.razon_social || "").trim() || null) : null,
        giro: cliEdit.es_empresa ? ((cliEdit.giro || "").trim() || null) : null,
        marca: (cliEdit.marca || "").trim() || null,
        notas: (cliEdit.notas || "").trim() || null,
        pago_anticipado: !!cliEdit.pago_anticipado,
        pago_anticipado_motivo: cliEdit.pago_anticipado ? ((cliEdit.pago_anticipado_motivo || "").trim() || "Solo con pago anticipado") : null,
        bloqueado: !!cliEdit.bloqueado,
        motivo_bloqueo: cliEdit.bloqueado ? ((cliEdit.motivo_bloqueo || "").trim() || "Bloqueado (sin motivo)") : null,
        bloqueado_por: cliEdit.bloqueado ? ((cliEdit.bloqueado_por || perfilNombre || "").trim() || null) : null,
        bloqueado_at: cliEdit.bloqueado ? (cliEdit.bloqueado_at || new Date().toISOString()) : null,
      };

      let guardado;
      if (cliEdit._nuevo) {
        const { data, error } = await supabase
          .from("clientes")
          .insert({ ...patch, activo: true })
          .select()
          .single();
        if (error) throw error;
        guardado = data;
        setClientes((prev) => [...prev, guardado].sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "")));
      } else {
        const { error } = await supabase.from("clientes").update(patch).eq("id", cliEdit.id);
        if (error) throw error;
        guardado = { ...cliEdit, ...patch };
        delete guardado._nuevo;
        setClientes((prev) => prev.map((c) => (c.id === guardado.id ? guardado : c)));
        if (cliente && cliente.id === guardado.id) setCliente(guardado);
      }
      setCliEdit(null);
      setOkCli(cliEdit._nuevo ? "Cliente creado." : "Cambios guardados.");
    } catch (err) {
      setOkCli("Error: " + (err.message || err));
    } finally {
      setGuardandoCli(false);
    }
  }
  // Desactivar = baja lógica (no borrado físico, para no romper pedidos/domicilios).
  async function desactivarCliente(c) {
    if (!c) return;
    if (!window.confirm(`¿Desactivar a "${c.nombre}"? Dejará de aparecer en búsquedas de Nuevo pedido. Sus pedidos históricos se conservan.`)) return;
    try {
      const { error } = await supabase.from("clientes").update({ activo: false }).eq("id", c.id);
      if (error) throw error;
      const actualizado = { ...c, activo: false };
      setClientes((prev) => prev.map((x) => (x.id === c.id ? actualizado : x)));
      setCliEdit(null);
      setOkCli("Cliente desactivado.");
    } catch (err) {
      setOkCli("Error: " + (err.message || err));
    }
  }
  // Reactivar = volver a la baja lógica. Vuelve a aparecer en Nuevo pedido.
  async function reactivarCliente(c) {
    if (!c) return;
    try {
      const { error } = await supabase.from("clientes").update({ activo: true }).eq("id", c.id);
      if (error) throw error;
      const actualizado = { ...c, activo: true };
      setClientes((prev) => prev.map((x) => (x.id === c.id ? actualizado : x)));
      setCliEdit(actualizado);
      setOkCli("Cliente reactivado.");
    } catch (err) {
      setOkCli("Error: " + (err.message || err));
    }
  }

  // ── Mantenedor de productos (admin) ────────────────────────
  async function cargarProductosAll() {
    setCargandoProd(true);
    setErrorProd("");
    try {
      const { data, error } = await supabase.from("productos").select("*").order("nombre");
      if (error) throw error;
      setProductosAll(data || []);
    } catch (e) {
      setErrorProd(mensajeError(e, "No se pudieron cargar los productos."));
    } finally {
      setCargandoProd(false);
    }
  }
  function nuevoProducto() {
    setOkProd("");
    setProdEdit({
      _nuevo: true,
      codigo: "", nombre: "", familia: "", descripcion: "",
      precio_lista: 0, activo: true, precio_variable: false, requiere_factura: false,
      modo_descuento_volumen: "ninguno", desc_volumen_umbral: null, desc_volumen_pct: null,
    });
  }
  function editarProducto(p) {
    setOkProd("");
    setProdEdit({ ...p, _nuevo: false });
  }
  async function guardarProducto() {
    if (!prodEdit) return;
    const nombre = (prodEdit.nombre || "").trim();
    const codigo = (prodEdit.codigo || "").trim();
    if (!nombre) { setOkProd("Error: el nombre es obligatorio."); return; }
    if (!codigo) { setOkProd("Error: el código (SKU) es obligatorio."); return; }
    setGuardandoProd(true);
    setOkProd("");
    try {
      const modo = prodEdit.modo_descuento_volumen || "ninguno";
      const patch = {
        codigo,
        nombre,
        familia: (prodEdit.familia || "").trim() || null,
        descripcion: (prodEdit.descripcion || "").trim() || null,
        precio_lista: Number(prodEdit.precio_lista) || 0,
        activo: !!prodEdit.activo,
        precio_variable: !!prodEdit.precio_variable,
        requiere_factura: !!prodEdit.requiere_factura,
        modo_descuento_volumen: modo,
        desc_volumen_umbral: modo === "porcentaje" ? (Number(prodEdit.desc_volumen_umbral) || null) : null,
        desc_volumen_pct: modo === "porcentaje" ? (Number(prodEdit.desc_volumen_pct) || null) : null,
      };
      if (prodEdit._nuevo) {
        const { error } = await supabase.from("productos").insert(patch);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("productos").update(patch).eq("id", prodEdit.id);
        if (error) throw error;
      }
      await cargarProductosAll();
      await recargarProductosActivos();
      setProdEdit(null);
      setOkProd(prodEdit._nuevo ? "Producto creado." : "Cambios guardados.");
    } catch (err) {
      setOkProd("Error: " + (err.message || err));
    } finally {
      setGuardandoProd(false);
    }
  }
  // Pausar / activar SKU: pausado (activo=false) deja de aparecer en Nuevo pedido.
  async function togglePausaProducto(p) {
    setOkProd("");
    try {
      const nuevo = !p.activo;
      const { error } = await supabase.from("productos").update({ activo: nuevo }).eq("id", p.id);
      if (error) throw error;
      setProductosAll((prev) => prev.map((x) => (x.id === p.id ? { ...x, activo: nuevo } : x)));
      await recargarProductosActivos();
      setOkProd(nuevo ? `"${p.nombre}" reactivado.` : `"${p.nombre}" pausado (no aparece en Nuevo pedido).`);
    } catch (err) {
      setOkProd("Error: " + (err.message || err));
    }
  }

  // ── Mantenedor de perfiles (admin) ─────────────────────────
  async function cargarPerfiles() {
    setCargandoPerf(true);
    setErrorPerf("");
    try {
      const { data, error } = await supabase.from("perfiles").select("*").order("nombre");
      if (error) throw error;
      setPerfiles(data || []);
    } catch (e) {
      setErrorPerf(mensajeError(e, "No se pudieron cargar los perfiles."));
    } finally {
      setCargandoPerf(false);
    }
  }
  function editarPerfil(p) {
    setOkPerf("");
    setPerfEdit({ ...p });
  }
  async function guardarPerfil() {
    if (!perfEdit) return;
    const esYo = session && perfEdit.id === session.user.id;
    // Salvaguarda: no permitir que el admin se quite a sí mismo el rol o se desactive (evita quedar sin acceso).
    if (esYo && (perfEdit.rol !== "admin" || !perfEdit.activo)) {
      setOkPerf("Error: no puedes quitarte tu propio rol admin ni desactivarte (evita bloqueo de acceso).");
      return;
    }
    setGuardandoPerf(true);
    setOkPerf("");
    try {
      const patch = {
        nombre: (perfEdit.nombre || "").trim() || null,
        rol: perfEdit.rol,
        activo: !!perfEdit.activo,
      };
      const { error } = await supabase.from("perfiles").update(patch).eq("id", perfEdit.id);
      if (error) throw error;
      setPerfiles((prev) => prev.map((x) => (x.id === perfEdit.id ? { ...x, ...patch } : x)));
      setPerfEdit(null);
      setOkPerf("Perfil actualizado.");
    } catch (err) {
      setOkPerf("Error: " + (err.message || err));
    } finally {
      setGuardandoPerf(false);
    }
  }

  // ── Al elegir cliente: domicilios + plan + descuentos ──────
  async function elegirCliente(c, domPreseleccionarId) {
    setCliente(c);
    setFechaManual(false);
    setFechaSug(null);
    setBuscarCliente("");
    setDomicilioId("");
    setPlanPrepago(null);
    setPlanPedidos([]);
    setConsumePlan(false);
    setAvisoRepetir("");
    setAvisoDeuda(null);
    setAvisoBidones(null);
    setSemaforoCli(null);
    setMarca(c.marca || "TrisQ");
    setRutFactura(c.rut || "");
    setTipoDocumento(c.es_empresa ? "factura" : "boleta");
    setDocumentoInmediato(false);

    const [dom, plan, dc] = await Promise.all([
      supabase.from("domicilios").select("*").eq("cliente_id", c.id).order("es_principal", { ascending: false }),
      supabase.from("planes_contratados").select("*").eq("cliente_id", c.id).eq("tipo", "prepago").in("estado", ["activo", "agotado"]).order("created_at", { ascending: false }),
      supabase.from("descuentos_cliente").select("*").eq("cliente_id", c.id).eq("activo", true),
    ]);

    const doms = dom.data || [];
    setDomicilios(doms);
    // Si se buscó por un identificador de domicilio (215-1), preseleccionar ese;
    // si no, el principal o el primero.
    const elegido =
      (domPreseleccionarId && doms.find((d) => d.id === domPreseleccionarId)) ||
      doms.find((d) => d.es_principal) ||
      doms[0];
    if (elegido) setDomicilioId(elegido.id);

    // Plan prepago vigente (activo o ya consumido) + sus condiciones del catálogo
    // y los pedidos que ya descontaron del plan (para el cupo del mes).
    // Los planes programados no se descuentan a pedido: sus entregas ya están creadas con fecha fija.
    const planCli = (plan.data || []).find((x) => x.modalidad !== "programado") || null;
    setPlanProg((plan.data || []).find((x) => x.modalidad === "programado") || null);
    if (planCli) {
      const [cat, pp] = await Promise.all([
        supabase.from("planes_catalogo").select("*").eq("codigo", planCli.plan_codigo).maybeSingle(),
        supabase.from("pedidos").select("id, numero_guia, plan_periodo, plan_unidades").eq("plan_contratado_id", planCli.id).eq("consume_plan", true),
      ]);
      setPlanPrepago({ ...planCli, cat: cat.data || {} });
      setPlanPedidos(pp.data || []);
    }

    setDescCliente(dc.data || []);
    // Abonos únicos (p. ej. devolución de un cobro): se cargan solos en el pedido
    // y se desactivan al guardarlo, para que se usen una sola vez.
    const abonos = (dc.data || []).filter((d) => d.tipo === "abono_unico" && Number(d.valor) > 0);
    setDescuentos((prev) => [
      ...prev.filter((d) => !d.abono_id),
      ...abonos.map((a) => ({ key: crypto.randomUUID(), origen: "cliente", descripcion: a.motivo || "Abono", monto: Number(a.valor), abono_id: a.id })),
    ]);

    // Alerta de deuda: entregas con Pago=No que aún no están cobradas
    try {
      const { data: pp } = await supabase
        .from("pedidos")
        .select("numero_guia, monto_total, cobro_cobrado, cobro_incobrable, cobro_abonado")
        .eq("cliente_id", c.id)
        .or("consume_plan.is.null,consume_plan.eq.false"); // pedidos de plan prepago: se pagan con la factura del plan
      const guias = (pp || []).filter((x) => x.numero_guia && !x.cobro_cobrado && !x.cobro_incobrable).map((x) => x.numero_guia);
      if (guias.length) {
        const { data: ents } = await supabase.from("dt_entregas").select("*").in("guide", guias);
        const guiasPagoNo = [...new Set((ents || []).filter((e) => esPagoNo(e)).map((e) => e.guide))];
        // Saldo real = monto - abonos (p. ej. saldo a favor aplicado); las guías ya cubiertas no cuentan.
        const conSaldo = (pp || [])
          .filter((x) => guiasPagoNo.includes(x.numero_guia))
          .map((x) => ({ guia: x.numero_guia, saldo: Math.max(0, (Number(x.monto_total) || 0) - (Number(x.cobro_abonado) || 0)), abonado: Number(x.cobro_abonado) || 0 }))
          .filter((x) => x.saldo > 0);
        if (conSaldo.length) {
          const monto = conSaldo.reduce((s, x) => s + x.saldo, 0);
          const abonado = conSaldo.reduce((s, x) => s + x.abonado, 0);
          setAvisoDeuda({ guias: conSaldo.map((x) => x.guia), monto, abonado });
        }
      }
    } catch { /* si falla (RLS), no bloqueamos el flujo */ }

    // Bidones vacíos pendientes de retiro: TODOS los del cliente que aún no se
    // retiran (agendados o no), con su detalle, para gestionarlos en este pedido.
    setAvisoBidones(null);
    setRetirarBidones(true);
    try {
      const { data: pp2 } = await supabase
        .from("pedidos")
        .select("numero_guia, bidones_proximo_pedido")
        .eq("cliente_id", c.id)
        .is("bidones_retirados_en", null);
      const pedPorGuia = {};
      (pp2 || []).forEach((x) => { if (x.numero_guia) pedPorGuia[x.numero_guia] = x; });
      const guiasCli = Object.keys(pedPorGuia);
      let entsBid = [];
      for (let i = 0; i < guiasCli.length; i += 200) {
        const { data } = await supabase
          .from("dt_entregas").select("guide, status, gestionado_en, chofer, bidon_pendiente")
          .in("guide", guiasCli.slice(i, i + 200)).gt("bidon_pendiente", 0);
        entsBid = entsBid.concat(data || []);
      }
      // Una fila por guía (la gestión más reciente).
      const porGuia = {};
      entsBid.forEach((e) => {
        const prev = porGuia[e.guide];
        const t = e.gestionado_en ? new Date(e.gestionado_en).getTime() : 0;
        const tp = prev?.gestionado_en ? new Date(prev.gestionado_en).getTime() : -1;
        if (!prev || t >= tp) porGuia[e.guide] = e;
      });
      const detalle = Object.values(porGuia)
        .map((e) => {
          const cant = bidonesPendientesDT(e);
          const f = e.gestionado_en ? new Date(e.gestionado_en) : null;
          return {
            guia: e.guide,
            cantidad: cant,
            fecha: f,
            dias: f ? Math.floor((Date.now() - f.getTime()) / 86400000) : 0,
            chofer: (e.chofer || "").trim(),
            agendado: !!pedPorGuia[e.guide]?.bidones_proximo_pedido,
          };
        })
        .filter((b) => b.cantidad > 0)
        .sort((a, b) => b.dias - a.dias);
      const total = detalle.reduce((s, b) => s + b.cantidad, 0);
      if (total > 0) setAvisoBidones({ cantidad: total, guias: detalle.map((b) => b.guia), detalle });
    } catch { /* si falla (RLS), no bloqueamos el flujo */ }

    calcSemaforo(c);
  }

  // ── Bloque 5: repetir última compra ────────────────────────
  // Precarga productos, cantidades, domicilio y forma de pago del último
  // pedido del cliente. El operador revisa y confirma. Desde nov-2026 se
  // replican también los precios de esa compra (precio pactado con el cliente);
  // si alguno difiere de la lista vigente, se avisa para revisarlo.
  async function repetirUltimaCompra() {
    if (!cliente) return;
    setRepitiendo(true);
    setAvisoRepetir("");
    setResultado(null);
    try {
      const { data: peds, error: ePed } = await supabase
        .from("pedidos")
        .select("*")
        .eq("cliente_id", cliente.id)
        .order("created_at", { ascending: false })
        .limit(1);
      if (ePed) throw ePed;
      const ult = (peds || [])[0];
      if (!ult) { setAvisoRepetir("Este cliente no tiene pedidos anteriores."); return; }

      const { data: lineas, error: eIt } = await supabase
        .from("pedido_items")
        .select("*")
        .eq("pedido_id", ult.id);
      if (eIt) throw eIt;

      // Mapear líneas a productos ACTIVOS. Los pausados/eliminados se omiten.
      const nuevas = [];
      const omitidos = [];
      const distintos = [];
      (lineas || []).forEach((l) => {
        const prod = productos.find((p) => p.id === l.producto_id);
        if (!prod) {
          omitidos.push(l.nombre || l.codigo || "producto");
          return;
        }
        const cantidad = Number(l.cantidad) || 1;
        const sugerido = precioSugerido(prod, cantidad, tramos);
        const anterior = l.precio_unit != null ? Number(l.precio_unit) : null;
        const usaAnterior = anterior != null && Number.isFinite(anterior);
        if (usaAnterior && anterior !== sugerido) distintos.push(`${prod.nombre} ${CLP(anterior)} (lista ${CLP(sugerido)})`);
        nuevas.push({
          key: crypto.randomUUID(),
          producto_id: prod.id,
          cantidad,
          precio_unit: usaAnterior ? anterior : sugerido,
          precio_editado: usaAnterior, // se mantiene aunque cambie la cantidad
        });
      });

      if (nuevas.length === 0) {
        setAvisoRepetir("La última compra no tiene productos disponibles hoy (todos pausados o eliminados).");
        return;
      }

      setItems(nuevas);
      // Los descuentos manuales no se arrastran; los abonos únicos del cliente se conservan.
      setDescuentos((prev) => prev.filter((d) => d.abono_id));

      // Domicilio del último pedido, si todavía existe entre los del cliente
      if (ult.domicilio_id && domicilios.some((d) => d.id === ult.domicilio_id)) {
        setDomicilioId(ult.domicilio_id);
      }
      // Documento y forma de pago del último pedido
      if (ult.tipo_documento && TIPOS_DOC.includes(ult.tipo_documento)) setTipoDocumento(ult.tipo_documento);
      if (ult.tipo_pago && TIPOS_PAGO.includes(ult.tipo_pago) && ult.tipo_pago !== "Plan PrePago") {
        setTipoPago(ult.tipo_pago);
      }

      const fecha = ult.created_at ? new Date(ult.created_at).toLocaleDateString("es-CL", { day: "2-digit", month: "short" }) : "";
      let msg = `Cargada la última compra${ult.numero_guia ? " (guía " + ult.numero_guia + ")" : ""}${fecha ? " del " + fecha : ""}: ${nuevas.length} línea(s) con los mismos precios de esa compra. Revisa y confirma.`;
      if (distintos.length) msg += ` ⚠ Precio distinto a la lista vigente: ${distintos.join(" · ")}.`;
      if (omitidos.length) msg += ` ⚠ No se cargaron (pausados/sin stock): ${omitidos.join(", ")}.`;
      setAvisoRepetir(msg);
    } catch (e) {
      setAvisoRepetir("Error al repetir la compra: " + mensajeError(e, "error desconocido"));
    } finally {
      setRepitiendo(false);
    }
  }

  // Resultados de búsqueda: por datos del cliente (nombre/RUT/código) y
  // también por el identificador del domicilio (ej. 215-1).
  const resultadosBusqueda = useMemo(() => {
    const q = buscarCliente.trim().toLowerCase();
    if (!q) return [];
    const porCliente = clientes
      .filter(
        (c) =>
          c.activo !== false &&
          ((c.nombre || "").toLowerCase().includes(q) ||
          (c.rut || "").toLowerCase().includes(q) ||
          (c.codigo_cliente || "").toLowerCase().includes(q))
      )
      .map((c) => ({ cliente: c, dom: null }));

    // Coincidencias por identificador_dt del domicilio (215-1)
    const porDomicilio = todosDomicilios
      .filter((d) => (d.identificador_dt || "").toLowerCase().includes(q))
      .map((d) => ({ cliente: clientes.find((c) => c.id === d.cliente_id), dom: d }))
      .filter((r) => r.cliente && r.cliente.activo !== false);

    // Unir evitando duplicar el mismo par cliente+domicilio
    const vistos = new Set();
    const todo = [...porDomicilio, ...porCliente].filter((r) => {
      const k = r.cliente.id + "|" + (r.dom?.id || "");
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    });
    return todo.slice(0, 8);
  }, [buscarCliente, clientes, todosDomicilios]);

  // ── Líneas de producto ─────────────────────────────────────
  // Logística inversa: deja el pedido como "Retiro de bidones vacíos" ($0).
  // La cantidad parte con los bidones pendientes del cliente (si hay) o 1.
  function prepararRetiro() {
    const rbv = productos.find((p) => esLineaRetiro(p));
    if (!rbv) { setResultado({ ok: false, msg: "Falta el producto RBV · Retiro bidones vacíos en la base." }); return; }
    setRetiroGuias(avisoBidones ? avisoBidones.detalle.map((b) => b.guia) : []);
    setItems([{
      key: crypto.randomUUID(),
      producto_id: rbv.id,
      cantidad: avisoBidones?.cantidad || 1,
      precio_unit: 0,
      precio_editado: true,
    }]);
    setDescuentos([]);
    setTipoDocumento("sin_documento");
    setDocumentoInmediato(false);
    setConsumePlan(false);
    if (avisoBidones) setRetirarBidones(true);
    setResultado(null);
  }

  // Marca/desmarca una guía pendiente en el retiro; la cantidad a retirar es
  // el total de bidones de las guías seleccionadas.
  function toggleRetiroGuia(guia) {
    const sel = retiroGuias.includes(guia) ? retiroGuias.filter((g) => g !== guia) : [...retiroGuias, guia];
    setRetiroGuias(sel);
    const total = (avisoBidones?.detalle || []).filter((b) => sel.includes(b.guia)).reduce((t, b) => t + b.cantidad, 0);
    if (total > 0) setItems((prev) => prev.map((it) => (esLineaRetiro(productos.find((p) => p.id === it.producto_id)) ? { ...it, cantidad: total } : it)));
  }

  function agregarItem() {
    const prod = productos[0];
    if (!prod) return;
    const cantidad = 1;
    setItems((prev) => [
      ...prev,
      {
        key: crypto.randomUUID(),
        producto_id: prod.id,
        cantidad,
        precio_unit: precioSugerido(prod, cantidad, tramos),
        precio_editado: false,
      },
    ]);
  }

  function cambiarProducto(key, producto_id) {
    setItems((prev) =>
      prev.map((it) => {
        if (it.key !== key) return it;
        const prod = productos.find((p) => p.id === producto_id);
        return {
          ...it,
          producto_id,
          precio_editado: false,
          precio_unit: precioSugerido(prod, it.cantidad, tramos),
        };
      })
    );
  }

  function cambiarCantidad(key, cantidad) {
    setItems((prev) =>
      prev.map((it) => {
        if (it.key !== key) return it;
        const prod = productos.find((p) => p.id === it.producto_id);
        return {
          ...it,
          cantidad,
          precio_unit: it.precio_editado ? it.precio_unit : precioSugerido(prod, cantidad, tramos),
        };
      })
    );
  }

  function cambiarPrecio(key, precio_unit) {
    setItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, precio_unit, precio_editado: true } : it))
    );
  }

  function quitarItem(key) {
    setItems((prev) => prev.filter((it) => it.key !== key));
  }

  // ── Descuentos ─────────────────────────────────────────────
  function agregarDescuento(base) {
    setDescuentos((prev) => [
      ...prev,
      { key: crypto.randomUUID(), origen: base?.origen || "manual", descripcion: base?.descripcion || "", monto: base?.monto || 0 },
    ]);
  }
  function cambiarDescuento(key, campo, valor) {
    setDescuentos((prev) => prev.map((d) => (d.key === key ? { ...d, [campo]: valor } : d)));
  }
  function quitarDescuento(key) {
    setDescuentos((prev) => prev.filter((d) => d.key !== key));
  }

  // ── Totales ────────────────────────────────────────────────
  const subtotal = items.reduce((s, it) => s + Math.round((Number(it.cantidad) || 0) * (Number(it.precio_unit) || 0)), 0);
  const totalDesc = descuentos.reduce((s, d) => s + (Number(d.monto) || 0), 0);
  const montoTotal = Math.max(0, subtotal - totalDesc);

  // Unidades que consume el plan prepago = recargas R20 del pedido.
  const unidadesPlan = items.reduce((s, it) => {
    const prod = productos.find((p) => p.id === it.producto_id);
    return prod && prod.codigo === "R20" ? s + (Number(it.cantidad) || 0) : s;
  }, 0);

  // ── Reglas del plan prepago (parametrizadas en planes_catalogo) ──
  // Cupo por mes calendario de la entrega: máx. N recargas y máx. M pedidos,
  // con mínimo K recargas por pedido. Lo que excede se cobra a precio excedente.
  const planInfo = (() => {
    if (!planPrepago) return null;
    const cat = planPrepago.cat || {};
    const maxMes = cat.max_unidades_mes ?? 4;
    const minPed = cat.min_unidades_pedido ?? 2;
    const maxPedMes = cat.max_pedidos_mes ?? 2;
    const precioExc = cat.precio_excedente ?? 2500;
    const precioPlan = cat.precio_unitario ?? null;
    const periodo = (fechaMin ? String(fechaMin).slice(0, 7) : hoyCL().slice(0, 7)) + "-01";
    const delMes = planPedidos.filter((p) => String(p.plan_periodo || "").slice(0, 10) === periodo);
    const unidadesMes = delMes.reduce((s, p) => s + (Number(p.plan_unidades) || 0), 0);
    const pedidosMes = delMes.length;
    const saldo = planPrepago.unidades_saldo ?? 0;
    const fechaEntrega = String(fechaMin || hoyCL()).slice(0, 10);
    const vencido = !!planPrepago.fecha_vencimiento && planPrepago.fecha_vencimiento < fechaEntrega;
    const cupoMes = Math.max(0, Math.min(maxMes - unidadesMes, saldo));
    let bloqueo = "";
    if (vencido) bloqueo = `El plan venció el ${fechaCLTexto(planPrepago.fecha_vencimiento)}: las recargas que no se usaron vencieron con el plan.`;
    else if (saldo <= 0) bloqueo = "Plan ya consumido: se le informa al cliente que completó sus recargas.";
    else if (pedidosMes >= maxPedMes) bloqueo = `Ya hizo ${pedidosMes} pedido(s) con el plan este mes (máximo ${maxPedMes}).`;
    else if (unidadesMes >= maxMes) bloqueo = `Ya usó las ${maxMes} recargas del mes.`;
    const nomMes = new Date(periodo + "T12:00:00").toLocaleDateString("es-CL", { month: "long" });
    return { maxMes, minPed, maxPedMes, precioExc, precioPlan, periodo, nomMes, unidadesMes, pedidosMes, saldo, cupoMes, bloqueo, vencido };
  })();

  // Si el plan no se puede usar en este pedido, se desmarca solo.
  useEffect(() => {
    if (consumePlan && planInfo?.bloqueo) setConsumePlan(false);
  }, [planInfo?.bloqueo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Si consume plan, el medio de pago es Plan PrePago y las recargas van al precio del plan.
  useEffect(() => {
    if (consumePlan) {
      setTipoPago("Plan PrePago");
      const pu = planInfo?.precioPlan;
      if (pu) setItems((prev) => prev.map((it) => {
        const prod = productos.find((p) => p.id === it.producto_id);
        return prod && prod.codigo === "R20" ? { ...it, precio_unit: pu } : it;
      }));
    } else if (tipoPago === "Plan PrePago") {
      setTipoPago("Por Cobrar");
    }
  }, [consumePlan]); // eslint-disable-line react-hooks/exhaustive-deps

  // Recargas fuera del plan: se cobran al precio excedente.
  function aplicarPrecioExcedente() {
    const pu = planInfo?.precioExc || 2500;
    setItems((prev) => prev.map((it) => {
      const prod = productos.find((p) => p.id === it.producto_id);
      return prod && prod.codigo === "R20" ? { ...it, precio_unit: pu } : it;
    }));
  }

  // ── Validación ─────────────────────────────────────────────
  const esPedidoCompra = items.some((it) => {
    const prod = productos.find((p) => p.id === it.producto_id);
    return prod && esLineaCompra(prod);
  });
  const lineasRetiro = items.filter((it) => esLineaRetiro(productos.find((p) => p.id === it.producto_id)));
  const esPedidoRetiro = items.length > 0 && lineasRetiro.length === items.length;
  const bidonesARetirar = lineasRetiro.reduce((s, it) => s + (Number(it.cantidad) || 0), 0);
  function validar() {
    if (!cliente) return "Elige un cliente.";
    if (cliente.lista_negra)
      return "Cliente en lista negra (deuda declarada incobrable). No se atiende.";
    if (cliente.bloqueado)
      return "Cliente bloqueado" + (cliente.motivo_bloqueo ? ": " + cliente.motivo_bloqueo : "") + ". No se puede generar el pedido.";
    if (cliente.pago_anticipado && avisoDeuda && avisoDeuda.monto > 0 && !esPedidoRetiro)
      return "Cliente con pago anticipado y deuda pendiente: no se puede tomar el pedido hasta que pague. Copia el mensaje de WhatsApp del resumen y envíaselo.";
    if (!domicilioId) return "Elige un domicilio de entrega.";
    if (items.length === 0) return "Agrega al menos un producto.";
    if (items.some((it) => !it.producto_id || Number(it.cantidad) <= 0)) return "Revisa cantidades y productos de las líneas.";
    if (lineasRetiro.length && !esPedidoRetiro)
      return "El retiro de bidones (logística inversa) va como pedido aparte: deja solo la línea RBV. Si además hay venta, usa el aviso \"Retirar estos bidones en esta entrega\".";
    if (esPedidoRetiro && lineasRetiro.some((it) => Number(it.precio_unit) !== 0))
      return "El retiro de bidones no tiene cobro: el precio debe ser $0.";
    if (esPedidoRetiro && totalDesc > 0) return "El retiro de bidones no lleva descuentos.";
    if (esPedidoRetiro && avisoBidones && retiroGuias.length) {
      const sel = avisoBidones.detalle.filter((b) => retiroGuias.includes(b.guia)).reduce((t, b) => t + b.cantidad, 0);
      if (bidonesARetirar < sel) return `Seleccionaste ${sel} bidón(es) pendientes; la cantidad a retirar no puede ser menor.`;
    }
    if (tipoDocumento === "factura" && !esPedidoRetiro && !rutFactura.trim()) return "Para factura necesitas el RUT de facturación.";
    if (esPedidoCompra)
      return "Las compras ya no se ingresan como pedido: regístrala en el menú Compras (no se envía a DispatchTrack).";
    if (esPedidoCompra && CAMPOS_PRECIO_PROV.some(({ k }) => Number(compraDet[k]) < 0))
      return "Las cantidades de la compra no pueden ser negativas.";
    if (consumePlan && planInfo) {
      if (planInfo.bloqueo) return "Plan prepago: " + planInfo.bloqueo + ` Este pedido se cobra a $${planInfo.precioExc.toLocaleString("es-CL")} por recarga.`;
      if (unidadesPlan < planInfo.minPed)
        return `Plan prepago: el mínimo por pedido es ${planInfo.minPed} recargas. Un pedido de ${unidadesPlan} no usa el plan y se cobra a $${planInfo.precioExc.toLocaleString("es-CL")} por recarga.`;
      if (unidadesPlan > planInfo.cupoMes)
        return `Plan prepago: este mes el plan cubre ${planInfo.cupoMes} recarga(s) más. Deja ${planInfo.cupoMes} en este pedido y las ${unidadesPlan - planInfo.cupoMes} restantes van en un pedido aparte a $${planInfo.precioExc.toLocaleString("es-CL")} c/u.`;
      if (items.some((it) => { const pr = productos.find((p) => p.id === it.producto_id); return !pr || pr.codigo !== "R20"; }))
        return "Plan prepago: el pedido con plan lleva solo recargas R20. Otros productos van en un pedido aparte.";
    }
    return "";
  }
  const errorValidacion = validar();

  // ── Guardar pedido ─────────────────────────────────────────
  // ── Reserva del Nº de pedido al iniciar la toma ────────────
  // Llama al correlativo atómico de la base (siguiente_numero_aq) y lo guarda
  // en este navegador para que sobreviva a un refresco mientras no se guarde.
  const LS_NUM_RESERVADO = "aq_numero_reservado";

  async function reservarNumero({ forzar = false } = {}) {
    if (numeroReservado && !forzar) return numeroReservado;
    setReservandoNum(true);
    setErrorReserva("");
    try {
      const { data, error } = await supabase.rpc("siguiente_numero_aq");
      if (error) throw error;
      const num = typeof data === "string" ? data : (Array.isArray(data) ? data[0] : null);
      if (!num) throw new Error("La base no devolvió un número.");
      setNumeroReservado(num);
      try { localStorage.setItem(LS_NUM_RESERVADO, num); } catch { /* noop */ }
      return num;
    } catch (e) {
      setErrorReserva(mensajeError(e, "No se pudo reservar el número."));
      return null;
    } finally {
      setReservandoNum(false);
    }
  }

  // Recupera una reserva pendiente de este navegador al cargar la app.
  useEffect(() => {
    try {
      const n = localStorage.getItem(LS_NUM_RESERVADO);
      if (n) setNumeroReservado(n);
    } catch { /* noop */ }
  }, []);

  // Reserva automática al entrar a "Nuevo pedido" si no hay una pendiente.
  useEffect(() => {
    if (vista === "nuevo" && credsListas && rol !== "gerencial" && !numeroReservado && !reservandoNum) {
      reservarNumero();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista, credsListas, rol]);

  // Distribuidor: al entrar a "Nuevo pedido", fija su propio cliente/domicilio
  // (resuelto por su identificador_dt) y lo deja no editable. Sus correlativos
  // siempre salen con SUS datos duros como contacto destino en DispatchTrack.
  useEffect(() => {
    if (rol !== "distribuidor" || vista !== "nuevo" || !credsListas) return;
    if (cliente) return; // ya fijado
    const ident = (distIdentDt || "").trim().toLowerCase();
    if (!ident) return;
    const dom = todosDomicilios.find((d) => (d.identificador_dt || "").toLowerCase() === ident);
    if (!dom) return;
    const c = clientes.find((x) => x.id === dom.cliente_id);
    if (c) elegirCliente(c, dom.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rol, vista, credsListas, distIdentDt, todosDomicilios, clientes, cliente]);

  // Piloto calendario de reparto: al elegir cliente o domicilio se calcula la fecha sugerida
  // (día de ruta de su comuna, ruta vecina o fuera de ruta) y se propone en Entrega.
  useEffect(() => {
    if (vista !== "nuevo" || rol === "distribuidor" || !cliente || !domicilioId) { setFechaSug(null); return; }
    const dom = domicilios.find((d) => d.id === domicilioId);
    if (!dom) return;
    let vivo = true;
    supabase.rpc("aq_fecha_sugerida", { p_comuna: dom.comuna || "" }).then(({ data, error }) => {
      if (!vivo || error || !data) return;
      setFechaSug(data);
      const f = data.sugerida?.fecha || (data.modo !== "calendario" ? null : null);
      if (f && !fechaManual) { setFechaMin(f + "T09:00"); setFechaMax(f + "T17:00"); }
    });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista, rol, cliente?.id, domicilioId, domicilios]);
  function elegirFechaReparto(f) {
    setFechaMin(f + "T09:00"); setFechaMax(f + "T17:00"); setFechaManual(false);
  }
  // Cómo quedó la fecha elegida respecto del calendario (se guarda en el pedido para medir el piloto).
  function motivoReparto() {
    if (!fechaSug) return null;
    if (fechaSug.modo === "a_pedido") return "a_pedido";
    if (fechaSug.modo !== "calendario") return "sin_calendario";
    const f = String(fechaMin || "").slice(0, 10);
    const op = (fechaSug.opciones || []).find((o) => o.fecha === f);
    if (op) return op.motivo;
    if (fechaSug.sugerida?.motivo === "fuera_de_ruta" && fechaSug.sugerida.fecha === f) return "fuera_de_ruta";
    return "manual";
  }

  // Distribuidor: su nombre de chofer es SIEMPRE el autor del pedido.
  useEffect(() => {
    if (rol === "distribuidor" && distChofer) setCreadoPor(distChofer);
  }, [rol, distChofer]);

  // Distribuidor: valores duros del pedido (no edita el formulario):
  // 1 línea CP1·Compra, cantidad 1, precio 0, y entrega = hoy.
  useEffect(() => {
    if (rol !== "distribuidor" || vista !== "nuevo") return;
    const cp1 = productos.find((p) => (p.codigo || "").toUpperCase() === "CP1");
    if (cp1 && items.length === 0) {
      setItems([{
        key: crypto.randomUUID(),
        producto_id: cp1.id,
        cantidad: 1,
        precio_unit: 0,
        precio_editado: true,
      }]);
    }
    setFechaMin(fechaHoy("09:00"));
    setFechaMax(fechaHoy("17:00"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rol, vista, productos, items.length]);

  async function guardarPedido() {
    const err = validar();
    if (err) {
      setResultado({ ok: false, msg: err });
      return;
    }
    setGuardando(true);
    setResultado(null);

    try {
      // 1) Cabecera. Si reservamos un número al iniciar, lo insertamos explícito
      // (la base NO consume otro, porque numero_guia se asigna por DEFAULT, no por trigger).
      const cabecera = {
        cliente_id: cliente.id,
        domicilio_id: domicilioId,
        ...(numeroReservado ? { numero_guia: numeroReservado } : {}),
        fecha_min_entrega: fechaMin ? new Date(fechaMin).toISOString() : null,
        fecha_max_entrega: fechaMax ? new Date(fechaMax).toISOString() : null,
        reparto_motivo: motivoReparto(),
        marca: marca || null,
        tipo_pago: esPedidoRetiro ? "Pedido Pagado" : tipoPago,
        por_cobrar: !esPedidoRetiro && tipoPago === "Por Cobrar",
        tipo_documento: esPedidoRetiro ? "sin_documento" : tipoDocumento,
        documento_inmediato: !esPedidoRetiro && tipoDocumento !== "sin_documento" && documentoInmediato,
        rut_factura: !esPedidoRetiro && tipoDocumento === "factura" ? rutFactura.trim() : null,
        monto_total: esPedidoRetiro ? 0 : montoTotal,
        es_retiro: esPedidoRetiro,
        origen: rol === "distribuidor" ? "distribuidor" : "formulario",
        observacion: [
          esPedidoRetiro ? `LOGÍSTICA INVERSA · Retiro de ${bidonesARetirar} bidón(es) vacío(s). Sin cobro, no lleva carga.` : "",
          observacion.trim(),
          esPedidoRetiro
            ? (retiroGuias.filter((g) => avisoBidones?.guias.includes(g)).length ? `Bidones pendientes que se devuelven: guía(s) ${retiroGuias.filter((g) => avisoBidones?.guias.includes(g)).join(", ")}.` : "")
            : avisoBidones && retirarBidones
              ? `Retirar ${avisoBidones.cantidad} bidón(es) vacío(s) pendiente(s) (guía(s) ${avisoBidones.guias.join(", ")}).`
              : "",
        ].filter(Boolean).join(" ") || null,
        es_fine: rol !== "distribuidor" && (esFine || esFineMini),
        fine_minimarket: rol !== "distribuidor" && esFineMini,
        estado_sync: "pendiente",
        creado_por: (rol === "distribuidor" ? (distChofer || creadoPor) : creadoPor).trim() || null,
        nro_jumpseller: nroDte.trim() || null,
        plan_contratado_id: consumePlan && planPrepago ? planPrepago.id : null,
        consume_plan: consumePlan && !!planPrepago,
        // Mes del plan al que se imputa (mes de la entrega) y recargas que consume.
        // El consumo del plan lo recalcula la base (trigger) con estos campos.
        plan_periodo: consumePlan && planInfo ? planInfo.periodo : null,
        plan_unidades: consumePlan && planPrepago ? unidadesPlan : 0,
        // La factura es la del plan: el pedido no se factura ni se cobra aparte.
        ...(consumePlan && planPrepago ? { factura_no_requerida: true } : {}),
        ...(esPedidoCompra ? {
          compra_proveedor: compraDet.proveedor.trim() || null,
          compra_recarga_20: Number(compraDet.recarga_20) || 0,
          compra_recarga_1012: Number(compraDet.recarga_1012) || 0,
          compra_bidon_nuevo_20: Number(compraDet.bidon_nuevo_20) || 0,
          compra_bidon_nuevo_12: Number(compraDet.bidon_nuevo_12) || 0,
        } : {}),
      };

      const { data: pedido, error: ePed } = await supabase
        .from("pedidos")
        .insert(cabecera)
        .select()
        .single();
      if (ePed) throw ePed;

      // 1b) Bidones pendientes: quedan agendados para retirarse con este pedido
      // (best-effort; en "Bidones" aparece el número de este pedido precargado).
      const guiasAgendar = esPedidoRetiro
        ? retiroGuias.filter((g) => avisoBidones?.guias.includes(g))
        : (avisoBidones && retirarBidones ? avisoBidones.guias : []);
      if (avisoBidones && guiasAgendar.length) {
        try {
          await supabase.from("pedidos")
            .update({ bidones_proximo_pedido: true, bidones_retiro_guia: pedido.numero_guia || null })
            .in("numero_guia", guiasAgendar)
            .is("bidones_retirados_en", null);
        } catch { /* no bloquea el pedido */ }
      }

      // 2) Líneas
      const lineas = items.map((it) => {
        const prod = productos.find((p) => p.id === it.producto_id);
        const cant = Number(it.cantidad) || 0;
        const pu = Number(it.precio_unit) || 0;
        return {
          pedido_id: pedido.id,
          producto_id: it.producto_id,
          nombre: prod ? prod.nombre : "",
          codigo: prod ? prod.codigo : null,
          cantidad: cant,
          precio_unit: pu,
        };
      });
      const { error: eItems } = await supabase.from("pedido_items").insert(lineas);
      if (eItems) throw eItems;

      // 3) Descuentos
      if (descuentos.length) {
        const ds = descuentos
          .filter((d) => Number(d.monto) > 0)
          .map((d) => ({
            pedido_id: pedido.id,
            origen: d.origen || "manual",
            descripcion: d.descripcion || null,
            monto: Number(d.monto) || 0,
            aplicado_por: creadoPor.trim() || null,
          }));
        if (ds.length) {
          const { error: eDesc } = await supabase.from("pedido_descuentos").insert(ds);
          if (eDesc) throw eDesc;
        }
      }

      // 3b) Abonos únicos usados: se desactivan para que no se apliquen de nuevo.
      const abonosUsados = descuentos.filter((d) => d.abono_id && Number(d.monto) > 0).map((d) => d.abono_id);
      if (abonosUsados.length) {
        await supabase.from("descuentos_cliente")
          .update({ activo: false, vigente_hasta: new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" }) })
          .in("id", abonosUsados);
      }

      // 4) Consumo de saldo del plan prepago
      let avisoPlan = "";
      // (lo descuenta la base automáticamente con plan_unidades; aquí solo se informa)
      if (cabecera.consume_plan && unidadesPlan > 0 && planInfo) {
        const consumidas = (planPrepago.unidades_consumidas || 0) + unidadesPlan;
        avisoPlan = ` Plan prepago: ${consumidas} de ${planPrepago.unidades_compradas} recargas consumidas.`;
      }

      // 5) Envío a DispatchTrack vía el puente (best-effort).
      let sync = "pendiente";
      let avisoSync = "Envío a DispatchTrack pendiente.";
      try {
        const r = await fetch(`${PUENTE_URL}/api/dispatches`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pedido, items: lineas }),
        });
        if (r.ok) {
          const data = await r.json();
          const dispatchId = data?.dispatchtrack?.dispatch_id || null;
          await supabase
            .from("pedidos")
            .update({
              estado_sync: "enviado_dt",
              dt_dispatch_id: dispatchId,
              enviado_at: new Date().toISOString(),
            })
            .eq("id", pedido.id);
          sync = "enviado_dt";
          avisoSync = "Enviado a DispatchTrack.";
        }
      } catch {
        /* el puente puede no tener aún el mapeo; el pedido queda guardado igual */
      }

      // 6) Mensaje de confirmación + correo al cliente (best-effort)
      const guia = pedido.numero_guia;
      const mensaje = mensajeConfirmacion(guia, cliente?.nombre)
        + (cabecera.consume_plan && planPrepago
          ? `\n\nPlan prepago: este pedido usa ${unidadesPlan} recargas de tu plan. Llevas ${(planPrepago.unidades_consumidas || 0) + unidadesPlan} de ${planPrepago.unidades_compradas} recargas consumidas.`
          : "");
      const emailDestino = emailValido(cliente?.email) ? cliente.email.trim() : null;

      // El correo de confirmación lo envía la base de datos al crear el pedido
      // (trigger trg_aviso_pedido → función aviso-pedido). Aquí solo se informa.
      // No se confirman al cliente: pedidos en $0, compras a proveedor ni despachos Fine.
      const pedidoInterno = !(Number(montoTotal) > 0)
        || lineas.some((l) => /^compra/i.test(String(l.nombre || "")))
        || esFine || esFineMini;
      const emailEnviado = !!emailDestino && !pedidoInterno;
      setConfirma({ guia, mensaje, emailEnviado, emailDestino, pedidoInterno, sync, planTexto: avisoPlan.trim() });
      setVista("confirmacion");

      // Documento inmediato: refrescamos la alerta al tiro.
      if (!esPedidoRetiro && tipoDocumento !== "sin_documento" && documentoInmediato) cargarDocsInm();
      setDocumentoInmediato(false);
      // Reset completo: volvemos al inicio en una pantalla limpia.
      setItems([]);
      setRetiroGuias([]);
      setDescuentos([]);
      setObservacion("");
      setCompraDet(COMPRA_VACIA);
      setEsFine(false);
      setEsFineMini(false);
      setNroDte("");
      setCliente(null);
      setDomicilioId("");
      setPlanPrepago(null);
      setPlanPedidos([]);
      setConsumePlan(false);
      setResultado(null);
      setNumeroReservado(null);
      try { localStorage.removeItem(LS_NUM_RESERVADO); } catch { /* noop */ }
    } catch (e) {
      setResultado({ ok: false, msg: "No se pudo guardar: " + mensajeError(e, "error desconocido") });
    } finally {
      setGuardando(false);
    }
  }

  // ── Métricas del dashboard (mes seleccionado) ──────────────
  // Mapas para resolver cliente y domicilio sin consultas nuevas.
  // Conteos de documentos pendientes (facturas de DT + documentos inmediatos).
  const pendDoc = (d) => !d.numero_documento_emitido && !d.factura_no_requerida;
  const boletasPendLista = (docsInm || []).filter((d) => d.tipo_documento === "boleta" && pendDoc(d));
  const sumupPorValidar = (sumupPre || []).filter((p) => p.estado === "por_validar");
  const factPendGuias = new Set([
    ...(facturasPend || []).filter((f) => pendDoc(f) && !f.factura_diferida).map((f) => f.numero_guia),
    ...(docsInm || []).filter((d) => d.tipo_documento === "factura" && pendDoc(d)).map((d) => d.numero_guia),
  ]);
  const clientePorId = useMemo(() => {
    const m = {};
    clientes.forEach((c) => { m[c.id] = c; });
    return m;
  }, [clientes]);
  const domPorId = useMemo(() => {
    const m = {};
    todosDomicilios.forEach((d) => { m[d.id] = d; });
    return m;
  }, [todosDomicilios]);

  const infoPedido = (p) => {
    const c = clientePorId[p.cliente_id];
    const d = domPorId[p.domicilio_id];
    return {
      nombre: c?.nombre || "Cliente",
      comuna: d?.comuna || d?.direccion || "",
      ident: d?.identificador_dt || c?.codigo_cliente || "",
    };
  };

  const dash = (() => {
    const ped = pedidosMes;
    const est = (p) => String(p.estado_entrega || p.estado || "").toLowerCase();
    const hoy = new Date().toISOString().slice(0, 10);
    // Cobro: deuda real = entrega con Pago=No y aún no cobrado (en el período)
    const conDeuda = ped.filter((p) => {
      if (p.consume_plan) return false; // se paga con la factura del plan
      const e = p.numero_guia ? entregasMap[p.numero_guia] : null;
      return e && esPagoNo(e) && !p.cobro_cobrado && !p.cobro_incobrable;
    });
    return {
      ingresados: ped.length,
      enviados: ped.filter((p) => p.estado_sync === "enviado_dt").length,
      pendientes: ped.filter((p) => p.estado_sync !== "enviado_dt").length,
      entregados: ped.filter((p) => est(p).includes("entreg")).length,
      paraHoy: ped.filter((p) => (p.fecha_min_entrega || "").slice(0, 10) === hoy).length,
      // Los pedidos con plan prepago no suman venta (la venta es la factura del plan).
      monto: ped.filter((p) => !p.consume_plan).reduce((s, p) => s + (Number(p.monto_total) || 0), 0),
      porCobrar: ped.filter((p) => p.por_cobrar).reduce((s, p) => s + (Number(p.monto_total) || 0), 0),
      tieneEstado: ped.some((p) => p.estado_entrega != null || p.estado != null),
      // Gestión de cobro
      deudaCount: conDeuda.length,
      deudaMonto: conDeuda.reduce((s, p) => s + Math.max(0, (Number(p.monto_total) || 0) - (Number(p.cobro_abonado) || 0)), 0),
      cobrados: ped.filter((p) => p.cobro_cobrado).length,
      recuperados: ped.filter((p) => p.cobro_recuperado).length,
      // Compra Proveedor (Aguas Altas) y Rendición Efectivo
      compraProveedor: ped.reduce((s, p) => {
        const e = p.numero_guia ? entregasMap[p.numero_guia] : null;
        return s + (esCompraProveedor(e) ? montoCompraProveedor(e) : 0);
      }, 0),
      rendicionEfectivo: ped.reduce((s, p) => {
        const e = p.numero_guia ? entregasMap[p.numero_guia] : null;
        return s + (esRendicionEfectivo(e) ? montoRendicion(e) : 0);
      }, 0),
      efectivoRecaudado: ped.reduce((s, p) => {
        const e = p.numero_guia ? entregasMap[p.numero_guia] : null;
        return s + (esEfectivoRecaudado(e) ? montoEfectivoRecaudado(e) : 0);
      }, 0),
    };
  })();

  // Estado de cobro de un pedido (para badge en el listado).
  const cobroDePedido = (p) => {
    const e = p.numero_guia ? entregasMap[p.numero_guia] : null;
    if (!e || !esPagoNo(e)) return null;
    if (p.cobro_cobrado) return { label: "Pagado", cls: "ok" };
    if (p.cobro_incobrable) return { label: "Incobrable", cls: "bad" };
    return { label: "Deuda", cls: "bad" };
  };

  // Resumen e índices de la ventana Cobranzas (histórico completo).
  const DIA_MS = 86400000;
  const montoCob = (o) => Number(o.pedido.monto_total) || montoEntrega(o.entrega) || 0;
  const abonadoCob = (o) => Number(o.pedido.cobro_abonado) || 0;
  // Saldo pendiente real de un pedido: monto − abonado (0 si ya está cobrado).
  const saldoCob = (o) => (o.pedido.cobro_cobrado || o.pedido.cobro_incobrable ? 0 : Math.max(0, montoCob(o) - abonadoCob(o)));
  // Saldo que quedó sin cobrar al declararse incobrable (castigado).
  const saldoIncob = (o) => (o.pedido.cobro_incobrable && !o.pedido.cobro_cobrado ? Math.max(0, montoCob(o) - abonadoCob(o)) : 0);
  // Dinero efectivamente recaudado de un pedido (cobro total o suma de abonos).
  const recaudadoCob = (o) => (o.pedido.cobro_cobrado ? montoCob(o) : abonadoCob(o));
  const diasDesdeEntrega = (o) => {
    const g = o.entrega?.gestionado_en ? new Date(o.entrega.gestionado_en).getTime() : null;
    return g ? Math.floor((Date.now() - g) / DIA_MS) : null;
  };

  const cobResumen = useMemo(() => {
    // Los pedidos declarados incobrables salen de la estadística de cobranza;
    // se informan aparte como castigados (lista negra).
    const todos = cobranzas || [];
    const items = todos.filter((o) => !o.pedido.cobro_incobrable);
    let incob = 0, incobCount = 0;
    todos.forEach((o) => { if (o.pedido.cobro_incobrable) { incob += saldoIncob(o); incobCount++; } });
    let generada = 0, cobrado = 0, pend = 0, pendCount = 0, venc = 0, vencCount = 0, recCount = 0;
    items.forEach((o) => {
      generada += montoCob(o);
      cobrado += recaudadoCob(o);
      const saldo = saldoCob(o);
      if (saldo > 0) {
        pend += saldo; pendCount++;
        const d = diasDesdeEntrega(o);
        if (d != null && d > 30) { venc += saldo; vencCount++; }
      }
      if (o.pedido.cobro_recuperado) recCount++;
    });
    return { generada, cobrado, pend, pendCount, venc, vencCount, recCount, total: items.length, incob, incobCount };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cobranzas]);

  const cobGrupos = useMemo(() => {
    const items = (cobranzas || []).filter((x) => {
      if (filtroCob === "listanegra") return !!x.pedido.cobro_incobrable;
      if (x.pedido.cobro_incobrable) return false;
      if (filtroCob === "pendientes") return !x.pedido.cobro_cobrado;
      if (filtroCob === "gestionados") return !!x.pedido.cobro_cobrado;
      if (filtroCob === "vencidos") return !x.pedido.cobro_cobrado;
      return true;
    });
    const map = {};
    items.forEach((o) => {
      const cid = o.pedido.cliente_id || "—";
      if (!map[cid]) map[cid] = { clienteId: cid, orders: [] };
      map[cid].orders.push(o);
    });
    // En Lista negra aparecen todos los clientes marcados, tengan o no pedidos en Cobranzas.
    if (filtroCob === "listanegra") {
      Object.values(clientePorId || {}).forEach((c) => {
        if (c && c.lista_negra && !map[c.id]) map[c.id] = { clienteId: c.id, orders: [] };
      });
    }
    const q = buscarCob.trim().toLowerCase();
    return Object.values(map)
      .map((g) => {
        const deuda = g.orders.reduce((s, o) => s + (filtroCob === "listanegra" ? saldoIncob(o) : saldoCob(o)), 0);
        const diasMax = g.orders.filter((o) => (filtroCob === "listanegra" ? saldoIncob(o) : saldoCob(o)) > 0).reduce((mx, o) => { const d = diasDesdeEntrega(o); return d != null && d > mx ? d : mx; }, 0);
        return { ...g, deuda, count: g.orders.length, diasMax };
      })
      .filter((g) => {
        if (filtroCob === "vencidos" && !(g.diasMax > 30)) return false;
        if (!q) return true;
        const cli = clientePorId[g.clienteId];
        if ((cli?.nombre || "").toLowerCase().includes(q)) return true;
        if ((cli?.rut || "").toLowerCase().includes(q)) return true;
        return g.orders.some((o) => {
          const dom = domPorId[o.pedido.domicilio_id];
          return (
            (o.pedido.numero_guia || "").toLowerCase().includes(q) ||
            (dom?.comuna || "").toLowerCase().includes(q) ||
            (o.entrega?.contact_name || "").toLowerCase().includes(q)
          );
        });
      })
      .sort((a, b) => b.deuda - a.deuda);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cobranzas, filtroCob, buscarCob, clientePorId, domPorId]);

  const pedidosFiltrados = useMemo(() => {
    const q = buscarPedido.trim().toLowerCase();
    const hoyStr = new Date().toISOString().slice(0, 10);
    return pedidosMes.filter((p) => {
      if (filtroEstado === "enviados" && p.estado_sync !== "enviado_dt") return false;
      if (filtroEstado === "pendientes" && p.estado_sync === "enviado_dt") return false;
      if (filtroEstado === "hoy" && (p.fecha_min_entrega || "").slice(0, 10) !== hoyStr) return false;
      if (!q) return true;
      const i = infoPedido(p);
      return (
        (p.numero_guia || "").toLowerCase().includes(q) ||
        i.nombre.toLowerCase().includes(q) ||
        i.comuna.toLowerCase().includes(q) ||
        i.ident.toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidosMes, filtroEstado, buscarPedido, clientePorId, domPorId]);

  const periodoLabel = (() => {
    const [y, m] = periodo.split("-").map(Number);
    const s = new Date(y, m - 1, 1).toLocaleDateString("es-CL", { month: "long", year: "numeric" });
    return s.charAt(0).toUpperCase() + s.slice(1);
  })();
  function cambiarPeriodo(delta) {
    const [y, m] = periodo.split("-").map(Number);
    setPeriodo(new Date(y, m - 1 + delta, 1).toISOString().slice(0, 7));
  }

  // ── Render ─────────────────────────────────────────────────
  // Pantalla de login (si hay credenciales de Supabase pero no hay sesión válida)
  if (credsListas && !authReady) {
    return (
      <div className="aq aq-login-wrap">
        <style>{css}</style>
        <div className="aq-card">Cargando…</div>
      </div>
    );
  }
  if (credsListas && (!session || !rol)) {
    return (
      <div className="aq aq-login-wrap">
        <style>{css}</style>
        <div className="aq-login">
          <img src="/logo-aquatrisq.png" className="aq-logo-big" alt="Aquatrisq" />
          <h1>Aquatrisq</h1>
          <p className="aq-login-sub">Gestión de pedidos</p>
          {session && !rol && (
            <div className="aq-result bad" style={{ marginBottom: 12 }}>
              Tu usuario no tiene un perfil asignado o está inactivo. Contacta al administrador.
            </div>
          )}
          <label className="aq-full">
            Email
            <input
              type="email"
              value={loginEmail}
              autoComplete="username"
              onChange={(e) => setLoginEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && iniciarSesion()}
            />
          </label>
          <label className="aq-full">
            Contraseña
            <input
              type="password"
              value={loginPass}
              autoComplete="current-password"
              onChange={(e) => setLoginPass(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && iniciarSesion()}
            />
          </label>
          {loginError && <div className="aq-result bad">{loginError}</div>}
          <button className="aq-btn" disabled={logueando || !loginEmail || !loginPass} onClick={iniciarSesion}>
            {logueando ? "Entrando…" : "Entrar"}
          </button>
          {session && !rol && (
            <button className="aq-link" style={{ marginTop: 12 }} onClick={cerrarSesion}>Cerrar sesión</button>
          )}
        </div>
      </div>
    );
  }

  // Lista "Pedidos del período" (inicio del operador y vista "Pedidos" del admin/operador).
  const seccionPedidosPeriodo = () => (
                <section className="aq-card">
                  <div className="aq-row-head">
                    <h2>Pedidos del período</h2>
                    <button className="aq-btn-sec" onClick={() => setVista("nuevo")}>+ Nuevo pedido</button>
                  </div>

                  <input
                    className="aq-buscar-ped"
                    placeholder="Buscar por guía, cliente o comuna…"
                    value={buscarPedido}
                    onChange={(e) => setBuscarPedido(e.target.value)}
                  />

                  {pedidosFiltrados.length === 0 ? (
                    <p className="aq-muted">
                      {pedidosMes.length === 0
                        ? `Sin pedidos en ${periodoLabel}.`
                        : "Ningún pedido coincide con el filtro."}
                    </p>
                  ) : (
                    <div className="aq-tabla">
                      {pedidosFiltrados.slice(0, 80).map((p) => {
                        const i = infoPedido(p);
                        const cobro = cobroDePedido(p);
                        return (
                          <div className="aq-tr aq-tr-click" key={p.id} onClick={() => abrirPedidoModal(p)} title="Ver detalle de entrega">
                            <div className="aq-tr-main">
                              <strong>{i.nombre}</strong>
                              <span className="aq-tr-sub">
                                {p.numero_guia || "—"}{i.comuna ? " · " + i.comuna : ""}
                              </span>
                            </div>
                            <span className="aq-tr-fecha">
                              {p.fecha_min_entrega
                                ? new Date(p.fecha_min_entrega).toLocaleDateString("es-CL", { day: "2-digit", month: "short" })
                                : p.created_at
                                ? new Date(p.created_at).toLocaleDateString("es-CL", { day: "2-digit", month: "short" })
                                : ""}
                            </span>
                            <span className="aq-tr-monto">
                              {CLP(p.monto_total)}
                              {p.por_cobrar && <em className="aq-pc" onClick={(e) => { e.stopPropagation(); abrirPedidoModal(p); }} title="Ver formulario de entrega / cobro">PC</em>}
                            </span>
                            {cobro
                              ? <span className={"aq-badge " + cobro.cls}>{cobro.label}</span>
                              : <span className={"aq-badge " + (p.estado_sync === "enviado_dt" ? "ok" : "warn")}>{p.estado_sync === "enviado_dt" ? "En DT" : "Pend."}</span>}
                          </div>
                        );
                      })}
                      {pedidosFiltrados.length > 80 && (
                        <p className="aq-muted" style={{ marginTop: 10 }}>
                          Mostrando 80 de {pedidosFiltrados.length}. Usa el buscador para acotar.
                        </p>
                      )}
                    </div>
                  )}
                </section>
  );

  return (
    <div className="aq">
      <style>{css}</style>

      {versionNueva && (
        <div className="aq-version-nueva">
          <span>🔄 Hay una versión nueva de la app. Recarga para usar los últimos cambios.</span>
          <button className="aq-btn-sec" onClick={() => window.location.reload()}>Recargar ahora</button>
        </div>
      )}

      {esOrbital && vista !== "hub" && (
        <BarraCompacta
          titulo={TITULOS_VISTA[vista] || ""}
          onInicio={() => setVista("hub")}
          vista={vista}
          onIr={irDesdeHub}
          avisos={{
            facturas: factPendGuias.size,
            boletas: boletasPendLista.length,
            sumup: sumupPorValidar.length,
            cobranzas: cobResumen.pendCount,
            bidones: bidonesPend ? bidonesPend.filter((b) => !b.bidones_retirados_en).reduce((s, b) => s + b.cantidad, 0) : 0,
          }}
        />
      )}
      {!esOrbital && (
      <header className="aq-header">
        <div className="aq-brand">
          <img src="/logo-aquatrisq.png" className="aq-logo" alt="Aquatrisq" />
          <div>
            <h1>Aquatrisq</h1>
            <p>Gestión de pedidos</p>
          </div>
        </div>
        {credsListas && rol && (
          <nav className="aq-nav">
            <button className={vista === "inicio" ? "on" : ""} onClick={() => setVista("inicio")}>Inicio</button>
            {rol !== "gerencial" && (
              <button className={vista === "nuevo" ? "on" : ""} onClick={() => setVista("nuevo")}>Nuevo pedido</button>
            )}
            {(rol === "admin" || rol === "operador") && (
              <button className={vista === "pedidos" ? "on" : ""} onClick={() => setVista("pedidos")}>Pedidos</button>
            )}
            {(rol === "admin" || rol === "operador") && (
              <button className={vista === "carga" ? "on" : ""} onClick={() => setVista("carga")}>Carga de rutas</button>
            )}
            {rol !== "gerencial" && rol !== "distribuidor" && (
              <button className={vista === "mantenedor" ? "on" : ""} onClick={() => setVista("mantenedor")}>{rol === "admin" ? "Mantenedores" : "Clientes"}</button>
            )}
            {rol !== "gerencial" && rol !== "distribuidor" && (
              <button className={vista === "cobranzas" ? "on" : ""} onClick={abrirCobranzas}>Cobranzas</button>
            )}
            <button className={vista === "compras" ? "on" : ""} onClick={() => setVista("compras")}>Compras</button>
            {rol !== "distribuidor" && (
              <button className={vista === "planes" ? "on" : ""} onClick={() => setVista("planes")}>Planes</button>
            )}
            {habitosHabilitado(rol) && (
              <button className={vista === "habitos" ? "on" : ""} onClick={() => setVista("habitos")}>Oportunidades</button>
            )}
            {(rol === "admin" || rol === "operador" || puedeFine) && (
              <button className={vista === "deudasprov" ? "on" : ""} onClick={() => setVista("deudasprov")}>{rol === "gerencial" ? "Proveedores · Fine" : "Pagos proveedor"}</button>
            )}
            {(rol === "admin" || rol === "operador") && (
              <button className={vista === "cotizaciones" ? "on" : ""} onClick={() => { setVista("cotizaciones"); setCotizEdit(null); }}>Cotizaciones</button>
            )}
            {(rol === "admin" || rol === "operador") && (
              <button className={vista === "facturas" ? "on" : ""} onClick={() => setVista("facturas")}>
                Facturas
                {factPendGuias.size > 0 && <span className="aq-nav-alert">{factPendGuias.size}</span>}
              </button>
            )}
            {(rol === "admin" || rol === "operador") && (
              <button className={vista === "boletas" ? "on" : ""} onClick={() => setVista("boletas")}>
                Boletas
                {boletasPendLista.length > 0 && <span className="aq-nav-alert">{boletasPendLista.length}</span>}
              </button>
            )}
            {(rol === "admin" || rol === "operador") && (
              <button className={vista === "sumup" ? "on" : ""} onClick={() => setVista("sumup")}>
                SumUp
                {sumupPorValidar.length > 0 && <span className="aq-nav-alert">{sumupPorValidar.length}</span>}
              </button>
            )}
            {(rol === "admin" || rol === "operador") && (
              <button className={vista === "bidones" ? "on" : ""} onClick={() => setVista("bidones")}>
                Bidones
                {bidonesPend && bidonesPend.filter((b) => !b.bidones_retirados_en).reduce((s, b) => s + b.cantidad, 0) > 0 && (
                  <span className="aq-nav-alert">{bidonesPend.filter((b) => !b.bidones_retirados_en).reduce((s, b) => s + b.cantidad, 0)}</span>
                )}
              </button>
            )}
            <span className="aq-user" title={rol}>
              {perfilNombre} · {rol}
              {rol === "admin" && <button className="aq-logout" onClick={() => { setLayout("orbital"); llegoHub.current = true; setVista("hub"); }}>Diseño nuevo</button>}
              <button className="aq-logout" onClick={cerrarSesion} aria-label="Cerrar sesión">Salir</button>
            </span>
          </nav>
        )}
      </header>
      )}

      <main className="aq-main">
        {!credsListas && (
          <div className="aq-card aq-warn">
            Falta conectar la base de datos. Pega tu URL y anon key de Supabase en <code>src/config.js</code> o
            configúralas como variables <code>VITE_</code> en Vercel.
          </div>
        )}

        {credsListas && cargando && <div className="aq-card">Cargando catálogos…</div>}
        {errorCarga && <div className="aq-card aq-error">No se pudieron cargar los datos: {errorCarga}</div>}

        {/* ===================== INICIO DISTRIBUIDOR ===================== */}
        {credsListas && vista === "inicio" && rol === "distribuidor" && (
          <section className="aq-card">
            <h2>Hola, {distChofer || perfilNombre}</h2>
            <p className="aq-muted">
              Genera un nuevo correlativo con tus datos ({distIdentDt || "sin identificador"}).
              Úsalo como referencia para gestionar la entrega en DispatchTrack: al asignarlo allá,
              quedará bajo tus credenciales para cierre como <strong>Entregado/Compra</strong> o <strong>Entregado/Compra Proveedor</strong>.
            </p>
            <button className="aq-btn" onClick={() => setVista("nuevo")}>+ Nuevo correlativo</button>
          </section>
        )}

        {/* ===================== PEDIDOS EMITIDOS ===================== */}
        {credsListas && vista === "pedidos" && (rol === "admin" || rol === "operador") && (
          <>
            <section className="aq-card aq-period">
              <button className="aq-per-nav" onClick={() => cambiarPeriodo(-1)} aria-label="Mes anterior">‹</button>
              <div className="aq-per-label">
                <span>Pedidos emitidos</span>
                <strong>{periodoLabel}</strong>
              </div>
              <button className="aq-per-nav" onClick={() => cambiarPeriodo(1)} aria-label="Mes siguiente" disabled={periodo >= hoyPeriodo()}>›</button>
            </section>
            <div className="aq-kpis">
              {[["todos", "Todos", dash.ingresados], ["pendientes", "Pend. DT", dash.pendientes], ["enviados", "En DT", dash.enviados], ["hoy", "Para hoy", dash.paraHoy]].map(([k, l, n]) => (
                <button key={k} className={"aq-kpi aq-kpi-btn" + (filtroEstado === k ? " on" : "")} onClick={() => setFiltroEstado(k)}>
                  <span>{l}</span><strong>{n ?? 0}</strong>
                </button>
              ))}
            </div>
            {cargandoDash ? <div className="aq-card">Cargando pedidos…</div> : seccionPedidosPeriodo()}
          </>
        )}

        {/* ===================== INICIO / DASHBOARD ===================== */}
        {credsListas && vista === "inicio" && rol !== "gerencial" && rol !== "distribuidor" && (
          <>
            <section className="aq-card aq-period">
              <button className="aq-per-nav" onClick={() => cambiarPeriodo(-1)} aria-label="Mes anterior">‹</button>
              <div className="aq-per-label">
                <span>Período</span>
                <strong>{periodoLabel}</strong>
              </div>
              <button
                className="aq-per-nav"
                onClick={() => cambiarPeriodo(1)}
                aria-label="Mes siguiente"
                disabled={periodo >= hoyPeriodo()}
              >›</button>
            </section>

            {errorDash && <div className="aq-card aq-error">No se pudo cargar el período: {errorDash}</div>}
            {cargandoDash ? (
              <div className="aq-card">Cargando período…</div>
            ) : (
              <>
                <div className="aq-kpis">
                  <button
                    className={"aq-kpi aq-kpi-btn" + (filtroEstado === "todos" ? " on" : "")}
                    onClick={() => setFiltroEstado("todos")}
                  >
                    <span>Ingresados</span><strong>{dash.ingresados}</strong>
                  </button>
                  <button
                    className={"aq-kpi aq-kpi-btn" + (filtroEstado === "enviados" ? " on" : "")}
                    onClick={() => setFiltroEstado("enviados")}
                  >
                    <span>Enviados a DT</span><strong>{dash.enviados}</strong>
                  </button>
                  <button
                    className={"aq-kpi aq-kpi-btn" + (filtroEstado === "pendientes" ? " on" : "")}
                    onClick={() => setFiltroEstado("pendientes")}
                  >
                    <span>Pendientes</span><strong>{dash.pendientes}</strong>
                  </button>
                  <button
                    className={"aq-kpi aq-kpi-btn" + (filtroEstado === "hoy" ? " on" : "")}
                    onClick={() => setFiltroEstado(filtroEstado === "hoy" ? "todos" : "hoy")}
                  >
                    <span>Para hoy</span><strong>{dash.paraHoy}</strong>
                  </button>
                </div>

                <div className="aq-money">
                  <div className="aq-money-card navy">
                    <span>Monto del mes</span>
                    <strong>{CLP(dash.monto)}</strong>
                  </div>
                  <button className="aq-money-card deuda" onClick={abrirCobranzas} title="Abrir gestión de cobro">
                    <span>Deuda por cobrar del mes</span>
                    <strong>{CLP(dash.deudaMonto)}</strong>
                    <em className="aq-money-sub">{dash.deudaCount} pedido(s) · cobrados {dash.cobrados} · recuperados {dash.recuperados} · histórico en Cobranzas</em>
                  </button>
                  <button
                    className={"aq-money-card proveedor" + ((cajaMes?.efectivo?.aRendir || 0) < 0 ? " neg" : "")}
                    onClick={() => setPopEfectivo(true)}
                    title="Ver desglose"
                  >
                    <span>Efectivo libre / a Rendir 🔎</span>
                    <strong>{CLP(cajaMes?.efectivo?.aRendir || 0)}</strong>
                    <em className="aq-money-sub">Recaudado {CLP(cajaMes?.efectivo?.recaudacion || 0)} − compras − prov. pagado − rendición</em>
                  </button>
                  <button
                    className="aq-money-card rendicion"
                    onClick={() => setPopProveedor(true)}
                    title="Ver desglose por proveedor"
                  >
                    <span>Pendiente pago proveedor 🔎</span>
                    <strong>{CLP(cajaMes?.provPendiente?.total || 0)}</strong>
                    <em className="aq-money-sub">{cajaMes?.provPendiente?.count || 0} factura(s) por pagar</em>
                  </button>
                  <button
                    className="aq-money-card efectivo"
                    onClick={() => setPopCosto(true)}
                    title="Ver detalle por día"
                  >
                    <span>Costo recargas del mes 🔎</span>
                    <strong>{CLP(cajaMes?.costo?.total || 0)}</strong>
                    <em className="aq-money-sub">Unidades Compra Proveedor (DT): 20L $600 · 12/10L $300</em>
                  </button>
                </div>

                {errorEvo && <div className="aq-card aq-error">No se pudo cargar la evolución: {errorEvo}</div>}
                {cargandoEvo && !evolucion ? (
                  <div className="aq-card">Cargando evolución…</div>
                ) : evolucion && (
                  <>
                    {/* Evolución mensual — solo administración (idéntico al panel gerencial, línea = Compras + Compra Proveedor) */}
                    {rol === "admin" && (
                      <section className="aq-card">
                        <h2>Evolución (últimos 6 meses)</h2>
                        {(() => {
                          const M = evolucion.meses;
                          const n = Math.max(1, M.length);
                          const W = 560, H = 220, padL = 10, padR = 10, padT = 24, padB = 42;
                          const plotW = W - padL - padR, plotH = H - padT - padB;
                          const band = plotW / n, barW = Math.min(46, band * 0.5);
                          const maxM = Math.max(1, ...M.map((m) => m.monto));
                          const maxC = Math.max(1, ...M.map((m) => m.compras));
                          const cx = (i) => padL + band * i + band / 2;
                          const yBar = (v) => padT + plotH - (v / maxM) * plotH;
                          const yLine = (v) => padT + plotH - (v / maxC) * plotH;
                          const corto = (v) => v >= 1000000
                            ? "$" + (v / 1e6).toFixed(1).replace(".", ",") + "M"
                            : v >= 1000 ? "$" + Math.round(v / 1000) + "k" : "$" + v;
                          const linea = M.map((m, i) => `${cx(i)},${yLine(m.compras)}`).join(" ");
                          return (
                            <div className="aq-evol">
                              <div className="aq-evol-leg">
                                <span className="aq-evol-leg-i"><span className="aq-evol-sw bar" /> Ingresos (barras)</span>
                                <span className="aq-evol-leg-i"><span className="aq-evol-sw line" /> Compras + Compra proveedor (línea)</span>
                              </div>
                              <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="aq-evol-svg" role="img"
                                aria-label="Evolución de ingresos (barras) y de compras más compra proveedor (línea) en los últimos 6 meses.">
                                <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} className="aq-evol-axis" />
                                {M.map((m, i) => (
                                  <g key={m.key}>
                                    <rect x={cx(i) - barW / 2} y={yBar(m.monto)} width={barW}
                                      height={Math.max(0, padT + plotH - yBar(m.monto))} rx="4" className="aq-evol-bar">
                                      <title>{m.label}: {CLP(m.monto)} · Compras {CLP(m.compras)}</title>
                                    </rect>
                                    <text x={cx(i)} y={yBar(m.monto) - 6} className="aq-evol-vbar">{m.monto ? corto(m.monto) : ""}</text>
                                    <text x={cx(i)} y={padT + plotH + 17} className="aq-evol-xlab">{m.label}</text>
                                    <text x={cx(i)} y={padT + plotH + 31} className="aq-evol-xsub">{CLP(m.compras)}</text>
                                  </g>
                                ))}
                                <polyline points={linea} className="aq-evol-pline" />
                                {M.map((m, i) => (
                                  <circle key={"p" + m.key} cx={cx(i)} cy={yLine(m.compras)} r="3.6" className="aq-evol-dot">
                                    <title>{m.label}: Compras + Compra proveedor {CLP(m.compras)}</title>
                                  </circle>
                                ))}
                              </svg>
                            </div>
                          );
                        })()}
                      </section>
                    )}

                    {/* Mejor mes como meta (idéntico al panel gerencial) */}
                    {(() => {
                      const todosM = evolucion.meses;
                      const actual = evolucion.mesActual;
                      // La meta es el mejor mes ANTERIOR al actual: si este mes lo supera, queda como referencia del récord previo.
                      const previos = todosM.filter((m) => m !== actual && m.key !== actual.key);
                      const mejor = previos.reduce((mx, m) => m.monto > mx.monto ? m : mx, { monto: 0, label: "—" });
                      const meta = mejor.monto;
                      const pct = meta > 0 ? Math.min(100, Math.round((actual.monto / meta) * 100)) : 0;
                      const superada = actual.monto >= meta && meta > 0;
                      return (
                        <section className="aq-card aq-meta-card">
                          <div className="aq-meta-head">
                            <div>
                              <h2>Meta del año</h2>
                              <p className="aq-muted" style={{ margin: "2px 0 0" }}>{superada ? "Meta anterior (récord previo)" : "Mejor mes histórico como referencia"}: <strong>{mejor.label}</strong> · {CLP(meta)}</p>
                            </div>
                            <div className="aq-meta-badge" style={{ background: superada ? "#e7f6ee" : "#fff7e6", color: superada ? "#1a7a45" : "#8a6400", border: "1px solid " + (superada ? "#9bd5b4" : "#f0d8a0") }}>
                              {superada ? "🏆 Meta superada" : pct + "% de la meta"}
                            </div>
                          </div>
                          <div className="aq-meta-row">
                            <span className="aq-meta-label">Este mes</span>
                            <span className="aq-meta-val">{CLP(actual.monto)}</span>
                            <span className="aq-meta-label">{superada ? "Meta anterior" : "Meta"}</span>
                            <span className="aq-meta-val">{CLP(meta)}</span>
                            <span className="aq-meta-label">Diferencia</span>
                            <span className="aq-meta-val" style={{ color: superada ? "#1a7a45" : "#b42318" }}>
                              {superada ? "+" : ""}{CLP(actual.monto - meta)}
                            </span>
                          </div>
                          <div className="aq-bullet">
                            <div className="aq-bullet-track">
                              <div className="aq-bullet-fill" style={{ width: pct + "%", background: superada ? "#1a9a52" : pct >= 75 ? "#00aeef" : pct >= 50 ? "#e0a400" : "#d92d20" }} />
                              <div className="aq-bullet-goal" title={"Meta: " + CLP(meta)} />
                            </div>
                            <div className="aq-bullet-labels">
                              <span>$0</span>
                              <span style={{ position: "absolute", left: "50%", transform: "translateX(-50%)" }}>{CLP(meta / 2)}</span>
                              <span>{CLP(meta)}</span>
                            </div>
                          </div>
                          <p className="aq-mini" style={{ marginTop: 6, color: "var(--muted)" }}>
                            La meta se actualiza automáticamente con el mes de mayor ingreso registrado. {superada ? `¡Nuevo récord este mes! Supera en ${CLP(actual.monto - meta)} al récord anterior (${mejor.label}); al cerrar el mes pasa a ser la nueva meta.` : `Faltan ${CLP(meta - actual.monto)} para superarla.`}
                          </p>
                        </section>
                      );
                    })()}
                  </>
                )}

                {(() => {
                  const factPendBase = (facturasPend || []).filter((f) => !f.numero_documento_emitido && !f.factura_no_requerida && !f.factura_diferida);
                  const factPend = [...factPendBase, ...(docsInm || []).filter((d) => d.tipo_documento === "factura" && pendDoc(d) && !factPendBase.some((f) => f.numero_guia === d.numero_guia))];
                  const bidPend = (bidonesPend || []).filter((b) => !b.bidones_retirados_en);
                  const bidTotal = bidPend.reduce((s, b) => s + b.cantidad, 0);
                  if (!factPend.length && !bidTotal && !boletasPendLista.length && !sumupPorValidar.length) return null;
                  const factCrit = factPend.filter((f) => f.dias >= 5).length;
                  return (
                    <div className="aq-gestion-alerts">
                      {sumupPorValidar.length > 0 && (
                        <button className="aq-alert-card warn" onClick={() => setVista("sumup")}>
                          <span>Pedidos SumUp por validar</span>
                          <strong>{sumupPorValidar.length}</strong>
                          <em className="aq-money-sub">Pagados en la tienda en línea · asignar chofer y fecha</em>
                        </button>
                      )}
                      {factPend.length > 0 && (
                        <button className="aq-alert-card bad" onClick={() => setVista("facturas")}>
                          <span>Facturas por emitir</span>
                          <strong>{factPend.length}</strong>
                          <em className="aq-money-sub">{factCrit > 0 ? `${factCrit} con 5+ días de atraso` : "Dentro de plazo"}</em>
                        </button>
                      )}
                      {boletasPendLista.length > 0 && (
                        <button className="aq-alert-card bad" onClick={() => setVista("boletas")}>
                          <span>Boletas por emitir</span>
                          <strong>{boletasPendLista.length}</strong>
                          <em className="aq-money-sub">Pedidas por el cliente al hacer el pedido</em>
                        </button>
                      )}
                      {bidTotal > 0 && (
                        <button className="aq-alert-card warn" onClick={() => setVista("bidones")}>
                          <span>Bidones pendientes de retiro</span>
                          <strong>{bidTotal}</strong>
                          <em className="aq-money-sub">En poder de {new Set(bidPend.map((b) => b.cliente_id)).size} cliente(s)</em>
                        </button>
                      )}
                    </div>
                  );
                })()}

                {rol === "operador" && seccionPedidosPeriodo()}

                {!dash.tieneEstado && (
                  <p className="aq-muted">
                    El estado “Entregado” se activará cuando conectemos el retorno de DispatchTrack.
                  </p>
                )}
              </>
            )}
          </>
        )}

        {/* ===================== DASHBOARD GERENCIAL ===================== */}
        {credsListas && vista === "inicio" && rol === "gerencial" && (
          <>
            {errorGer && <div className="aq-card aq-error">No se pudo cargar el panel: {errorGer}</div>}
            {cargandoGer && !ger ? (
              <div className="aq-card">Cargando panel…</div>
            ) : ger ? (
              <>
                <div className="aq-kpis">
                  <div className="aq-kpi">
                    <span>Ingresos del mes</span><strong>{CLP(ger.mesActual.monto)}</strong>
                  </div>
                  <div className="aq-kpi">
                    <span>Pedidos del mes</span><strong>{ger.mesActual.count}</strong>
                  </div>
                  <div className="aq-kpi">
                    <span>Ticket promedio</span><strong>{CLP(ger.ticket)}</strong>
                  </div>
                  <div className={"aq-kpi" + (ger.venc30 && ger.venc30.monto > 0 ? " aq-kpi-venc" : "")}>
                    <span>Deuda +30 días</span><strong>{CLP(ger.venc30 ? ger.venc30.monto : 0)}</strong>
                  </div>
                </div>

                {/* Caja del mes: operaciones de efectivo del chofer */}
                <div className="aq-kpis aq-kpis-2">
                  <button
                    className={"aq-kpi aq-kpi-btn aq-kpi-cash" + ((ger.efectivo?.aRendir || 0) < 0 ? " neg" : "")}
                    onClick={() => setPopEfectivo(true)}
                    title="Ver desglose"
                  >
                    <span>Efectivo libre / a Rendir 🔎</span>
                    <strong>{CLP(ger.efectivo ? ger.efectivo.aRendir : 0)}</strong>
                    <em className="aq-kpi-sub">
                      Recaudado {CLP(ger.efectivo?.recaudacion || 0)} − compras − prov. pagado − rendición
                    </em>
                  </button>
                  <button
                    className={"aq-kpi aq-kpi-btn aq-kpi-prov" + ((ger.provPendiente?.total || 0) > 0 ? " on-warn" : "")}
                    onClick={() => setPopProveedor(true)}
                    title="Ver desglose por proveedor"
                  >
                    <span>Pendiente pago proveedor 🔎</span>
                    <strong>{CLP(ger.provPendiente ? ger.provPendiente.total : 0)}</strong>
                    <em className="aq-kpi-sub">{ger.provPendiente?.count || 0} factura(s) por pagar</em>
                  </button>
                </div>

                {/* Evolución mensual */}
                <section className="aq-card">
                  <h2>Evolución (últimos 6 meses)</h2>
                  {(() => {
                    const M = ger.meses;
                    const n = Math.max(1, M.length);
                    const W = 560, H = 220, padL = 10, padR = 10, padT = 24, padB = 42;
                    const plotW = W - padL - padR, plotH = H - padT - padB;
                    const band = plotW / n, barW = Math.min(46, band * 0.5);
                    const maxM = Math.max(1, ...M.map((m) => m.monto));
                    const maxC = Math.max(1, ...M.map((m) => m.count));
                    const cx = (i) => padL + band * i + band / 2;
                    const yBar = (v) => padT + plotH - (v / maxM) * plotH;
                    const yLine = (v) => padT + plotH - (v / maxC) * plotH;
                    const corto = (v) => v >= 1000000
                      ? "$" + (v / 1e6).toFixed(1).replace(".", ",") + "M"
                      : v >= 1000 ? "$" + Math.round(v / 1000) + "k" : "$" + v;
                    const linea = M.map((m, i) => `${cx(i)},${yLine(m.count)}`).join(" ");
                    return (
                      <div className="aq-evol">
                        <div className="aq-evol-leg">
                          <span className="aq-evol-leg-i"><span className="aq-evol-sw bar" /> Ingresos (barras)</span>
                          <span className="aq-evol-leg-i"><span className="aq-evol-sw line" /> Pedidos (línea)</span>
                        </div>
                        <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="aq-evol-svg" role="img"
                          aria-label="Evolución de ingresos (barras) y pedidos (línea) en los últimos 6 meses.">
                          <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} className="aq-evol-axis" />
                          {M.map((m, i) => (
                            <g key={m.key}>
                              <rect x={cx(i) - barW / 2} y={yBar(m.monto)} width={barW}
                                height={Math.max(0, padT + plotH - yBar(m.monto))} rx="4" className="aq-evol-bar">
                                <title>{m.label}: {CLP(m.monto)} · {m.count} ped.</title>
                              </rect>
                              <text x={cx(i)} y={yBar(m.monto) - 6} className="aq-evol-vbar">{m.monto ? corto(m.monto) : ""}</text>
                              <text x={cx(i)} y={padT + plotH + 17} className="aq-evol-xlab">{m.label}</text>
                              <text x={cx(i)} y={padT + plotH + 31} className="aq-evol-xsub">{m.count} ped.</text>
                            </g>
                          ))}
                          <polyline points={linea} className="aq-evol-pline" />
                          {M.map((m, i) => (
                            <circle key={"p" + m.key} cx={cx(i)} cy={yLine(m.count)} r="3.6" className="aq-evol-dot">
                              <title>{m.label}: {m.count} pedido(s)</title>
                            </circle>
                          ))}
                        </svg>
                      </div>
                    );
                  })()}
                </section>

                {/* Mejor mes como meta */}
                {(() => {
                  const todosM = ger.meses;
                  const actual = ger.mesActual;
                  // La meta es el mejor mes ANTERIOR al actual: si este mes lo supera, queda como referencia del récord previo.
                  const previos = todosM.filter((m) => m !== actual && m.key !== actual.key);
                  const mejor = previos.reduce((mx, m) => m.monto > mx.monto ? m : mx, { monto: 0, label: "—" });
                  const meta = mejor.monto;
                  const pct = meta > 0 ? Math.min(100, Math.round((actual.monto / meta) * 100)) : 0;
                  const superada = actual.monto >= meta && meta > 0;
                  return (
                    <section className="aq-card aq-meta-card">
                      <div className="aq-meta-head">
                        <div>
                          <h2>Meta del año</h2>
                          <p className="aq-muted" style={{ margin: "2px 0 0" }}>{superada ? "Meta anterior (récord previo)" : "Mejor mes histórico como referencia"}: <strong>{mejor.label}</strong> · {CLP(meta)}</p>
                        </div>
                        <div className="aq-meta-badge" style={{ background: superada ? "#e7f6ee" : "#fff7e6", color: superada ? "#1a7a45" : "#8a6400", border: "1px solid " + (superada ? "#9bd5b4" : "#f0d8a0") }}>
                          {superada ? "🏆 Meta superada" : pct + "% de la meta"}
                        </div>
                      </div>
                      <div className="aq-meta-row">
                        <span className="aq-meta-label">Este mes</span>
                        <span className="aq-meta-val">{CLP(actual.monto)}</span>
                        <span className="aq-meta-label">{superada ? "Meta anterior" : "Meta"}</span>
                        <span className="aq-meta-val">{CLP(meta)}</span>
                        <span className="aq-meta-label">Diferencia</span>
                        <span className="aq-meta-val" style={{ color: superada ? "#1a7a45" : "#b42318" }}>
                          {superada ? "+" : ""}{CLP(actual.monto - meta)}
                        </span>
                      </div>
                      {/* Bullet chart */}
                      <div className="aq-bullet">
                        <div className="aq-bullet-track">
                          <div className="aq-bullet-fill" style={{ width: pct + "%", background: superada ? "#1a9a52" : pct >= 75 ? "#00aeef" : pct >= 50 ? "#e0a400" : "#d92d20" }} />
                          <div className="aq-bullet-goal" title={"Meta: " + CLP(meta)} />
                        </div>
                        <div className="aq-bullet-labels">
                          <span>$0</span>
                          <span style={{ position: "absolute", left: "50%", transform: "translateX(-50%)" }}>{CLP(meta / 2)}</span>
                          <span>{CLP(meta)}</span>
                        </div>
                      </div>
                      <p className="aq-mini" style={{ marginTop: 6, color: "var(--muted)" }}>
                        La meta se actualiza automáticamente con el mes de mayor ingreso registrado. {superada ? `¡Nuevo récord este mes! Supera en ${CLP(actual.monto - meta)} al récord anterior (${mejor.label}); al cerrar el mes pasa a ser la nueva meta.` : `Faltan ${CLP(meta - actual.monto)} para superarla.`}
                      </p>
                    </section>
                  );
                })()}

                <div className="aq-grid2">
                  {/* Mix de productos */}
                  <section className="aq-card">
                    <div className="aq-card-head">
                      <h2>Mix de productos</h2>
                      <div className="aq-toggle">
                        <button className={mixVista === "torta" ? "on" : ""} onClick={() => setMixVista("torta")}>Torta</button>
                        <button className={mixVista === "barras" ? "on" : ""} onClick={() => setMixVista("barras")}>Barras</button>
                      </div>
                    </div>
                    {ger.mix.length === 0 ? (
                      <p className="aq-muted">Sin ventas en el período.</p>
                    ) : mixVista === "barras" ? (() => {
                      const maxC = Math.max(1, ...ger.mix.map((p) => p.cantidad));
                      return (
                        <div className="aq-hbars">
                          {ger.mix.map((p) => (
                            <div className="aq-hbar" key={p.nombre}>
                              <div className="aq-hbar-head">
                                <span className="aq-hbar-name">{p.nombre}</span>
                                <span className="aq-hbar-num">{p.cantidad} un · {CLP(p.valor)}</span>
                              </div>
                              <div className="aq-hbar-track">
                                <div className="aq-hbar-fill" style={{ width: Math.round((p.cantidad / maxC) * 100) + "%" }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })() : (() => {
                      const COLORS = ["#1f3b73", "#0fae8e", "#378add", "#ef9f27", "#7f77dd", "#d85a30", "#888780"];
                      const total = ger.mix.reduce((s, p) => s + p.cantidad, 0) || 1;
                      const r = 54, C = 2 * Math.PI * r;
                      let acc = 0;
                      const segs = ger.mix.map((p, i) => {
                        const frac = p.cantidad / total;
                        const len = frac * C;
                        const seg = { ...p, color: COLORS[i % COLORS.length], len, off: -acc, pct: Math.round(frac * 100) };
                        acc += len;
                        return seg;
                      });
                      return (
                        <div className="aq-torta">
                          <div className="aq-torta-svg">
                            <svg viewBox="0 0 140 140" width="140" height="140" role="img"
                              aria-label="Distribución del mix de productos por unidades.">
                              <circle cx="70" cy="70" r={r} fill="none" stroke="var(--line)" strokeWidth="24" />
                              {segs.map((s) => (
                                <circle key={s.nombre} cx="70" cy="70" r={r} fill="none" stroke={s.color} strokeWidth="24"
                                  strokeDasharray={`${s.len.toFixed(2)} ${(C - s.len).toFixed(2)}`}
                                  strokeDashoffset={s.off.toFixed(2)} transform="rotate(-90 70 70)">
                                  <title>{s.nombre}: {s.cantidad} un ({s.pct}%)</title>
                                </circle>
                              ))}
                            </svg>
                            <div className="aq-torta-centro">
                              <strong>{total}</strong>
                              <span>unidades</span>
                            </div>
                          </div>
                          <div className="aq-torta-leg">
                            {segs.map((s) => (
                              <div className="aq-torta-leg-i" key={s.nombre}>
                                <span className="aq-torta-pt" style={{ background: s.color }} />
                                <span className="aq-torta-nom">{s.nombre}</span>
                                <span className="aq-torta-pct">{s.pct}%</span>
                                <span className="aq-torta-det">{s.cantidad} un · {CLP(s.valor)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </section>

                  {/* Pedidos por comuna (mapa RM) */}
                  <section className="aq-card">
                    <h2>Pedidos por comuna</h2>
                    {ger.comunas.length === 0 ? (
                      <p className="aq-muted">Sin pedidos en el período.</p>
                    ) : (
                      <>
                        <MapaComunasRM comunas={ger.comunas} />
                        <div className="aq-comuna-list">
                          {ger.comunas.slice(0, 10).map((c) => (
                            <span className="aq-comuna-chip" key={c.comuna}>
                              {c.comuna} <strong>{c.count}</strong>
                            </span>
                          ))}
                        </div>
                        {(() => {
                          const sinUbic = ger.comunas.filter((c) => !COORDS_POR_CLAVE[claveComuna(c.comuna)]);
                          return sinUbic.length ? (
                            <p className="aq-muted" style={{ marginTop: 8 }}>
                              Sin ubicación en el mapa: {sinUbic.map((c) => `${c.comuna} (${c.count})`).join(", ")}
                            </p>
                          ) : null;
                        })()}
                      </>
                    )}
                  </section>
                </div>

                <p className="aq-muted">
                  Datos de los últimos 6 meses. Cumplimiento de entrega y cobranza por antigüedad se sumarán al conectar el retorno de DispatchTrack.
                </p>

              </>
            ) : (
              <div className="aq-card aq-muted">Sin datos para mostrar todavía.</div>
            )}
          </>
        )}

                {/* ── Pop-up: Efectivo libre / a Rendir ── */}
                {popEfectivo && cajaView?.efectivo && (
                  <div className="aq-modal-ov" onClick={() => setPopEfectivo(false)}>
                    <div className="aq-modal" onClick={(e) => e.stopPropagation()}>
                      <div className="aq-modal-head">
                        <div>
                          <strong>Efectivo libre / a Rendir</strong>
                          <span className="aq-muted">Movimientos del mes en curso por persona · parte del saldo que viene del mes anterior</span>
                        </div>
                        <button className="aq-link" onClick={() => setPopEfectivo(false)}>Cerrar ✕</button>
                      </div>

                      <div style={{ margin: "0 0 12px" }}>
                        <button
                          className="aq-btn-sec"
                          onClick={() => descargarResumenEjecutivo(cajaView).catch(() => alert("No se pudo generar el Excel. Reintenta con conexión."))}
                        >
                          ⬇ Descargar resumen ejecutivo (Excel · una hoja por chofer)
                        </button>
                      </div>

                      <DesgloseEfectivoMes ef={cajaView.efectivo} CLP={CLP} />
                    </div>
                  </div>
                )}

                {/* ── Pop-up: Pendiente de pago a proveedor ── */}
                {popProveedor && cajaView?.provPendiente && (
                  <div className="aq-modal-ov" onClick={() => setPopProveedor(false)}>
                    <div className="aq-modal" onClick={(e) => e.stopPropagation()}>
                      <div className="aq-modal-head">
                        <div>
                          <strong>Pendiente de pago a proveedor</strong>
                          <span className="aq-muted">Facturas con Estado = Pendiente · saldo acumulado (todos los meses)</span>
                        </div>
                        <button className="aq-link" onClick={() => setPopProveedor(false)}>Cerrar ✕</button>
                      </div>

                      <div className="aq-desglose">
                        <div className="aq-desglose-row total">
                          <span>Total por pagar</span>
                          <strong>{CLP(cajaView.provPendiente.total)}</strong>
                        </div>
                      </div>

                      {cajaView.provResumen && (
                        <div className="aq-desglose" style={{ marginTop: 8 }}>
                          <div className="aq-desglose-row">
                            <span>Generado (acumulado)</span>
                            <strong>{CLP(cajaView.provResumen.generado)}</strong>
                          </div>
                          <div className="aq-desglose-row">
                            <span>Pagado</span>
                            <strong className="pos">{CLP(cajaView.provResumen.pagado)}</strong>
                          </div>
                          <div className="aq-desglose-row total">
                            <span>Pendiente</span>
                            <strong className="neg">{CLP(cajaView.provResumen.pendiente)}</strong>
                          </div>
                        </div>
                      )}

                      {cajaView.provPendiente.proveedores.length === 0 ? (
                        <p className="aq-muted">Sin facturas pendientes.</p>
                      ) : (
                        <div className="aq-modal-edit">
                          <strong>Desglose por proveedor</strong>
                          {cajaView.provPendiente.proveedores.map((p, i) => (
                            <div className="aq-prov-grupo" key={"pp" + i}>
                              <div className="aq-det-line aq-prov-cab">
                                <span>{p.proveedor} · {p.count} fact.<em className="aq-det-chofer">{p.choferes.join(", ")}</em></span>
                                <span>{CLP(p.monto)}</span>
                              </div>
                              {p.facturas.map((f, j) => (
                                <div className="aq-det-line aq-prov-fact" key={"f" + i + "_" + j}>
                                  <span>{f.guide ? "Guía " + f.guide : "Factura"}<em className="aq-det-chofer">{f.chofer}</em></span>
                                  <span>{CLP(f.monto)}</span>
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

        {/* ── Pop-up: Costo de recargas del mes (detalle por día contraíble) ── */}
        {popCosto && (
          <div className="aq-modal-ov" onClick={() => setPopCosto(false)}>
            <div className="aq-modal" onClick={(e) => e.stopPropagation()}>
              <div className="aq-modal-head">
                <div>
                  <strong>Costo recargas del mes</strong>
                  <span className="aq-muted">Unidades de Compra Proveedor (DispatchTrack) · 20L $600 · 12/10L $300</span>
                </div>
                <button className="aq-link" onClick={() => setPopCosto(false)}>Cerrar ✕</button>
              </div>

              <div className="aq-desglose">
                <div className="aq-desglose-row total">
                  <span>Costo total</span>
                  <strong>{CLP(cajaMes?.costo?.total || 0)}</strong>
                </div>
              </div>

              {cajaMes?.costo && (
                <div className="aq-modal-edit">
                  <strong>Por formato</strong>
                  <div className="aq-det-line">
                    <span>20 lts<em className="aq-det-chofer">{cajaMes.costo.u20} u · $600 c/u</em></span>
                    <span>{CLP(cajaMes.costo.u20 * 600)}</span>
                  </div>
                  <div className="aq-det-line">
                    <span>12 lts<em className="aq-det-chofer">{cajaMes.costo.u12} u · $300 c/u</em></span>
                    <span>{CLP(cajaMes.costo.u12 * 300)}</span>
                  </div>
                  <div className="aq-det-line">
                    <span>10 lts<em className="aq-det-chofer">{cajaMes.costo.u10} u · $300 c/u</em></span>
                    <span>{CLP(cajaMes.costo.u10 * 300)}</span>
                  </div>
                </div>
              )}

              {cajaMes?.costo && cajaMes.costo.porDia.length > 0 ? (
                <div className="aq-modal-edit">
                  <strong>Detalle por día</strong>
                  {cajaMes.costo.porDia.map((d, i) => (
                    <details key={"cd" + i}>
                      <summary className="aq-det-line aq-prov-cab" style={{ cursor: "pointer", listStyle: "revert" }}>
                        <span>{d.dia}<em className="aq-det-chofer">{d.u20}×20L · {d.u12}×12L · {d.u10}×10L</em></span>
                        <span>{CLP(d.total)}</span>
                      </summary>
                      {d.items.map((it, j) => (
                        <div className="aq-det-line aq-prov-fact" key={"cdi" + i + "_" + j}>
                          <span>{it.guide ? "Guía " + it.guide : "Registro"}<em className="aq-det-chofer">{it.proveedor} · {it.u20}×20L {it.u12}×12L {it.u10}×10L</em></span>
                          <span>{CLP(it.costo)}</span>
                        </div>
                      ))}
                    </details>
                  ))}
                </div>
              ) : (
                <p className="aq-muted">Sin unidades de Compra Proveedor en el período.</p>
              )}
            </div>
          </div>
        )}

        {/* ===================== CUENTA FINE (admin, gerencial y perfiles con acceso) ===================== */}
        {credsListas && vista === "deudasprov" && puedeFine && (() => {
          const desp = fineDesp || [];
          const movs = fineMov || [];
          const totItems = desp.reduce((s, d) => s + (Number(d.items) || 0), 0);
          const totCargo = desp.reduce((s, d) => s + (Number(d.valor) || 0), 0);
          const itemsNormal = desp.filter((d) => !d.fine_minimarket).reduce((s, d) => s + (Number(d.items) || 0), 0);
          const itemsMini = desp.filter((d) => d.fine_minimarket).reduce((s, d) => s + (Number(d.items) || 0), 0);
          const totPagos = movs.filter((m) => m.tipo === "pago").reduce((s, m) => s + (Number(m.monto) || 0), 0);
          const totCred = movs.filter((m) => m.tipo === "credito_recarga").reduce((s, m) => s + (Number(m.monto) || 0), 0);
          const saldoFine = Math.max(0, totCargo - totPagos - totCred);
          // Los abonos cubren los despachos del más antiguo al más nuevo.
          let resto = totPagos + totCred;
          let acum = 0;
          const filas = desp.map((d) => {
            const valor = Number(d.valor) || 0;
            const cubierto = Math.min(valor, resto);
            resto -= cubierto;
            const pend = valor - cubierto;
            acum += pend;
            return { ...d, valor, cubierto, pend, hastaAqui: acum };
          });
          const enRuta = filas.filter((f) => !f.gestionado);
          const pendientes = filas.filter((f) => f.gestionado && f.pend > 0);
          const pagados = filas.filter((f) => f.gestionado && f.pend === 0);
          const comprasAguafine = (deudasProv || []).filter((d) => /fine/i.test(d.proveedor || "") && !d.pagado);
          const fFecha = (v) => v ? new Date(v).toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "2-digit" }) : "—";
          return (
            <section className="aq-card">
              <div className="aq-modal-head" style={{ marginBottom: 8 }}>
                <div>
                  <h2 style={{ margin: 0 }}>Despachos Fine</h2>
                  <span className="aq-muted">Entregas hechas por cuenta de Fine · {CLP(800)} por ítem entregado ({CLP(400)} en pedidos Mini Market). Lo que Fine debe se paga en dinero o se usa como crédito para pagar recargas a Aguafine.</span>
                </div>
                <button className="aq-btn-sec" onClick={() => { cargarFine(); cargarDeudasProv(); }} disabled={cargandoFine}>↻ Actualizar</button>
              </div>

              {errorFine && !fineModal && <div className="aq-error" style={{ marginBottom: 8 }}>{errorFine}</div>}
              {okFine && <div className="aq-result ok" style={{ marginBottom: 8 }}>{okFine}</div>}
              {cargandoFine && <p className="aq-muted">Cargando cuenta Fine…</p>}

              {!cargandoFine && fineDesp && (
                <>
                  <div className="aq-desglose" style={{ marginBottom: 12 }}>
                    <div className="aq-desglose-row"><span>Ítems despachados</span><strong>{totItems}</strong></div>
                    <div className="aq-desglose-row"><span>Fine ({itemsNormal} × {CLP(800)})</span><strong>{CLP(itemsNormal * 800)}</strong></div>
                    {itemsMini > 0 && <div className="aq-desglose-row"><span>Fine Mini Market ({itemsMini} × {CLP(400)})</span><strong>{CLP(itemsMini * 400)}</strong></div>}
                    <div className="aq-desglose-row"><span>Total generado</span><strong>{CLP(totCargo)}</strong></div>
                    <div className="aq-desglose-row"><span>Pagado por Fine</span><strong className="pos">{CLP(totPagos)}</strong></div>
                    <div className="aq-desglose-row"><span>Usado como crédito en recargas</span><strong className="pos">{CLP(totCred)}</strong></div>
                    <div className="aq-desglose-row total"><span>Fine nos debe hoy</span><strong className={saldoFine > 0 ? "neg" : "pos"}>{CLP(saldoFine)}</strong></div>
                  </div>

                  {saldoFine > 0 && (
                    <div className="aq-fact-acciones" style={{ marginBottom: 14 }}>
                      <button className="aq-btn" style={{ marginTop: 0 }} onClick={() => abrirFineModal({ tipo: "pago", titulo: "Pago de Fine", maximo: saldoFine, montoSugerido: saldoFine })}>
                        Registrar pago de Fine
                      </button>
                    </div>
                  )}

                  {filas.length === 0 && <p className="aq-muted">Aún no hay pedidos marcados como "Pedido de Fine".</p>}
                  {filas.length > 0 && (
                    <div className="aq-det-line" style={{ alignItems: "center", gap: 8 }}>
                      <span style={{ flex: 1 }}>
                        Detalle de despachos
                        <em className="aq-det-chofer">
                          {filas.length} despacho(s) · {pendientes.length} pendiente(s) de pago{enRuta.length > 0 ? ` · ${enRuta.length} en ruta` : ""}
                        </em>
                      </span>
                      <button className="aq-btn-sec" disabled={descargandoFine} onClick={() => descargarExcelFine(filas)}>
                        {descargandoFine ? "Generando…" : "⬇ Descargar Excel"}
                      </button>
                    </div>
                  )}

                  <div style={{ marginTop: 20 }}>
                    <strong>Usar como crédito en recargas Aguafine</strong>
                    <p className="aq-mini" style={{ margin: "4px 0 8px" }}>
                      Paga una compra pendiente a Aguafine con lo que Fine nos debe. La compra queda abonada en Pagos a proveedor y baja la deuda de Fine.
                    </p>
                    {saldoFine <= 0 && <p className="aq-muted">No hay crédito disponible de Fine.</p>}
                    {saldoFine > 0 && deudasProv === null && <p className="aq-muted">Cargando compras a Aguafine…</p>}
                    {saldoFine > 0 && deudasProv && comprasAguafine.length === 0 && <p className="aq-muted">No hay compras pendientes a Aguafine.</p>}
                    {saldoFine > 0 && comprasAguafine.map((d) => {
                      const saldoCompra = d.saldo ?? d.monto;
                      const max = Math.min(saldoCompra, saldoFine);
                      return (
                        <div className="aq-det-line aq-prov-cab" key={"cr" + d.numero_guia} style={{ alignItems: "center", gap: 8 }}>
                          <span style={{ flex: 1 }}>
                            Guía {d.numero_guia}<em className="aq-det-chofer">{d.mes} · {d.chofer}{Number(d.abonado) > 0 ? ` · Abonado ${CLP(d.abonado)}` : ""} · Saldo {CLP(saldoCompra)}</em>
                          </span>
                          <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                            {CLP(d.monto)}
                            <button className="aq-btn-sec" onClick={() => abrirFineModal({ tipo: "credito", titulo: `Pagar compra ${d.numero_guia} con crédito Fine`, compra: d, maximo: max, montoSugerido: max })}>Pagar con crédito</button>
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {movs.length > 0 && (
                    <div style={{ marginTop: 20 }}>
                      <strong>Movimientos</strong>
                      {movs.map((m) => (
                        <div className="aq-det-line" key={m.id}>
                          <span>
                            {m.tipo === "pago" ? "Pago de Fine" : `Crédito aplicado a compra ${m.guia_proveedor}`}
                            <em className="aq-det-chofer">{fFecha(m.fecha)}{m.registrado_por ? " · " + m.registrado_por : ""}{m.nota ? " · " + m.nota : ""}</em>
                          </span>
                          <span>{CLP(m.monto)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          );
        })()}

        {/* ===================== PAGOS A PROVEEDOR (admin/operador) ===================== */}
        {credsListas && vista === "deudasprov" && (rol === "admin" || rol === "operador") && (
          <section className="aq-efch-wrap">
            <EfectivoChoferes caja={cajaHoy} cargando={cargandoCajaHoy} onActualizar={cargarCajaHoy} onDetalle={() => setPopEfectivo(true)} CLP={CLP} />
          </section>
        )}
        {credsListas && vista === "deudasprov" && (rol === "admin" || rol === "operador") && (
          <section className="aq-card">
            <div className="aq-modal-head" style={{ marginBottom: 8 }}>
              <div>
                <h2 style={{ margin: 0 }}>Pagos a proveedor</h2>
                <span className="aq-muted">Compras a proveedor por mes, según la fecha en que se generó la deuda · marca cada una como pagada con su respaldo bancario.</span>
              </div>
              <button className="aq-btn-sec" onClick={cargarDeudasProv} disabled={cargandoDeudas}>↻ Actualizar</button>
            </div>

            {errorDeudas && <div className="aq-error" style={{ marginBottom: 8 }}>{errorDeudas}</div>}
            {cargandoDeudas && <p className="aq-muted">Cargando deudas…</p>}
            {!cargandoDeudas && deudasProv && deudasProv.length === 0 && (
              <p className="aq-muted">No hay compras a proveedor registradas.</p>
            )}

            {!cargandoDeudas && deudasProv && deudasProv.length > 0 && (() => {
              const saldoDe = (arr) => arr.filter((d) => !d.pagado).reduce((s, d) => s + (d.saldo ?? d.monto), 0);
              // Acumulado 12 meses: solo referencial.
              const acumGen = deudasProv.reduce((s, d) => s + d.monto, 0);
              const acumSaldo = saldoDe(deudasProv);
              // Mes seleccionado (por fecha de generación de la deuda).
              const mesHoy = mesSantiago(new Date());
              const delMes = deudasProv.filter((d) => d.mes_deuda === mesProv);
              const totGen = delMes.reduce((s, d) => s + d.monto, 0);
              const totSaldo = saldoDe(delMes);
              const totPagado = totGen - totSaldo; // pagos completos + abonos parciales
              // Saldo pendiente de otros meses, para que no se pierda de vista.
              const pendOtros = {};
              deudasProv.forEach((d) => {
                if (d.pagado || d.mes_deuda === mesProv) return;
                pendOtros[d.mes_deuda] = (pendOtros[d.mes_deuda] || 0) + (d.saldo ?? d.monto);
              });
              const mesesPendOtros = Object.keys(pendOtros).sort().reverse();
              const mesMin = moverMes(mesHoy, -11);
              // Resumen por mes para la sección referencial.
              const porMes = {};
              deudasProv.forEach((d) => {
                const k = d.mes_deuda;
                if (!porMes[k]) porMes[k] = { gen: 0, items: [] };
                porMes[k].gen += d.monto;
                porMes[k].items.push(d);
              });
              const filasMes = Object.keys(porMes).sort().reverse().map((k) => {
                const saldo = saldoDe(porMes[k].items);
                return { mes: k, gen: porMes[k].gen, pag: porMes[k].gen - saldo, saldo };
              });

              // Arrastre: lo que quedó impago de meses anteriores se trae al mes visible, dentro de
              // la tarjeta de cada proveedor, para ir pagando/abonando lo más antiguo primero.
              // Al pagarlo aquí, en su mes de origen queda pagado (saldo 0).
              const arrastre = deudasProv.filter((d) => !d.pagado && d.mes_deuda < mesProv && (d.saldo ?? d.monto) > 0);
              const totArrastre = saldoDe(arrastre);
              const grupos = {};
              const agregar = (d, esArrastre) => {
                const key = d.proveedor || "Proveedor sin nombre";
                if (!grupos[key]) grupos[key] = { proveedor: key, items: [], arrastre: [] };
                grupos[key][esArrastre ? "arrastre" : "items"].push(d);
              };
              delMes.forEach((d) => agregar(d, false));
              arrastre.forEach((d) => agregar(d, true));
              const porFecha = (a, b) => String(a.fecha_deuda || "").localeCompare(String(b.fecha_deuda || ""));
              const listaProv = Object.values(grupos).map((g) => {
                const pendMes = g.items.filter((d) => !d.pagado);
                const pagadas = g.items.filter((d) => d.pagado);
                const gen = g.items.reduce((s, d) => s + d.monto, 0);
                const pendDelMes = pendMes.reduce((s, d) => s + (d.saldo ?? d.monto), 0);
                const pendArrastre = g.arrastre.reduce((s, d) => s + (d.saldo ?? d.monto), 0);
                // Pendientes: primero lo más antiguo (arrastre), luego lo del mes.
                const pendientes = [...g.arrastre.map((d) => ({ ...d, arrastre: true })).sort(porFecha), ...pendMes.sort(porFecha)];
                const pend = pendDelMes + pendArrastre;
                const pag = gen - pendDelMes;
                const pct = gen > 0 ? Math.round((pag / gen) * 100) : 0;
                return { proveedor: g.proveedor, pendientes, pagadas, gen, pend, pag, pct, pendArrastre, nArrastre: g.arrastre.length };
              });
              listaProv.sort((a, b) => b.pend - a.pend || b.gen - a.gen);
              // Recurrentes con tarjeta propia; el resto se junta en "Otros proveedores" por categoría.
              const listaRec = listaProv.filter((g) => RE_PROV_RECURRENTE.test(g.proveedor));
              const listaOtros = listaProv.filter((g) => !RE_PROV_RECURRENTE.test(g.proveedor));
              const resumirGrupo = (nombre, gs, extra) => {
                const pendientes = gs.flatMap((g) => g.pendientes).sort(porFecha);
                const pagadas = gs.flatMap((g) => g.pagadas).sort(porFecha);
                const gen = gs.reduce((t, g) => t + g.gen, 0);
                const pend = gs.reduce((t, g) => t + g.pend, 0);
                const pag = gs.reduce((t, g) => t + g.pag, 0);
                const pendArrastre = gs.reduce((t, g) => t + g.pendArrastre, 0);
                return { proveedor: nombre, pendientes, pagadas, gen, pend, pag, pct: gen > 0 ? Math.round((pag / gen) * 100) : 0, pendArrastre, ...extra };
              };
              let grupoOtros = null;
              if (listaOtros.length) {
                const porCat = {};
                listaOtros.forEach((g) => {
                  [...g.pendientes, ...g.pagadas].forEach((d) => {
                    const c = categoriaOtroProveedor(d);
                    if (!porCat[c]) porCat[c] = { pendientes: [], pagadas: [], gen: 0, pend: 0, pag: 0, pendArrastre: 0 };
                    const pc = porCat[c], sal = d.saldo ?? d.monto;
                    if (d.pagado) pc.pagadas.push(d); else pc.pendientes.push(d);
                    if (d.arrastre) pc.pendArrastre += sal; else pc.gen += d.monto;
                    if (!d.pagado) pc.pend += sal;
                  });
                });
                const subgrupos = Object.entries(porCat).map(([cat, pc]) => resumirGrupo(cat, [{ ...pc, pag: pc.gen - (pc.pend - pc.pendArrastre) }], { esCategoria: true }))
                  .sort((a, b) => b.pend - a.pend || b.gen - a.gen);
                grupoOtros = resumirGrupo("Otros proveedores", subgrupos, { subgrupos });
              }

              return (
                <>
                  <div className="aq-period" style={{ marginBottom: 10 }}>
                    <button className="aq-per-nav" onClick={() => setMesProv((m) => moverMes(m, -1))} disabled={mesProv <= mesMin} aria-label="Mes anterior">‹</button>
                    <div className="aq-per-label"><span>Deuda generada en</span><strong>{etiquetaMes(mesProv)}</strong></div>
                    <button className="aq-per-nav" onClick={() => setMesProv((m) => moverMes(m, 1))} disabled={mesProv >= mesHoy} aria-label="Mes siguiente">›</button>
                  </div>

                  <div className="aq-desglose" style={{ marginBottom: 10 }}>
                    <div className="aq-desglose-row"><span>Generado en {etiquetaMes(mesProv).toLowerCase()}</span><strong>{CLP(totGen)}</strong></div>
                    <div className="aq-desglose-row"><span>Pagado / abonado</span><strong className="pos">{CLP(totPagado)}</strong></div>
                    <div className="aq-desglose-row total"><span>Saldo pendiente del mes</span><strong className="neg">{CLP(totSaldo)}</strong></div>
                    {totArrastre > 0 && (
                      <>
                        <div className="aq-desglose-row"><span>Saldo pendiente de meses anteriores</span><strong className="neg">{CLP(totArrastre)}</strong></div>
                        <div className="aq-desglose-row total"><span>Total por pagar</span><strong className="neg">{CLP(totSaldo + totArrastre)}</strong></div>
                      </>
                    )}
                  </div>

                  {mesesPendOtros.length > 0 && (
                    <div className="aq-muted" style={{ fontSize: 13, marginBottom: 16 }}>
                      Pendiente de otros meses:{" "}
                      {mesesPendOtros.map((k, i) => (
                        <span key={k}>
                          {i > 0 && " · "}
                          <button className="aq-link" onClick={() => setMesProv(k)}>{etiquetaMes(k)} {CLP(pendOtros[k])}</button>
                        </span>
                      ))}
                    </div>
                  )}

                  {delMes.length === 0 && arrastre.length === 0 && (
                    <p className="aq-muted">No hay compras a proveedor generadas en {etiquetaMes(mesProv).toLowerCase()}.</p>
                  )}

                  {(() => {
                  const tarjetaProv = (g, anidada) => {
                    const claveG = (anidada ? "provcat-" : "prov-") + g.proveedor;
                    const abierto = !!grupoAbierto[claveG];
                    const seleccionadas = g.pendientes.filter((d) => seleccionPago[d.numero_guia]);
                    const totalSel = seleccionadas.reduce((s, d) => s + (d.saldo ?? d.monto), 0);
                    const todasMarcadas = g.pendientes.length > 0 && g.pendientes.every((d) => seleccionPago[d.numero_guia]);
                    const rDona = 26, cDona = 2 * Math.PI * rDona;
                    const largoPago = (g.pct / 100) * cDona;
                    return (
                      <div className={"aq-prov-tarjeta" + (anidada ? " aq-prov-anidada" : "")} key={(anidada ? "cat-" : "") + g.proveedor}>
                        <div className="aq-prov-tarjeta-head" onClick={() => setGrupoAbierto((prev) => ({ ...prev, [claveG]: !prev[claveG] }))}>
                          <div className="aq-prov-dona">
                            <svg viewBox="0 0 64 64" width="52" height="52" role="img" aria-label={`${g.proveedor}: ${g.pct}% pagado`}>
                              <circle cx="32" cy="32" r={rDona} fill="none" stroke="var(--bad)" strokeWidth="10" />
                              <circle cx="32" cy="32" r={rDona} fill="none" stroke="var(--ok)" strokeWidth="10"
                                strokeDasharray={`${largoPago.toFixed(2)} ${(cDona - largoPago).toFixed(2)}`}
                                transform="rotate(-90 32 32)">
                                <title>{g.proveedor}: pagado {CLP(g.pag)} · pendiente {CLP(g.pend)}</title>
                              </circle>
                            </svg>
                            <span className="aq-prov-dona-pct">{g.pct}%</span>
                          </div>
                          <div className="aq-prov-tarjeta-info">
                            <strong>{g.proveedor}</strong>
                            <span className="aq-muted">
                              {g.pendientes.length} pendiente(s) · {g.pagadas.length} pagada(s) · {CLP(g.gen)} generado
                              {g.pendArrastre > 0 ? ` · incluye ${CLP(g.pendArrastre)} de meses anteriores` : ""}
                            </span>
                          </div>
                          <div className="aq-prov-tarjeta-nums">
                            <span className="aq-prov-num pos">{CLP(g.pag)}</span>
                            <span className="aq-prov-num neg">{CLP(g.pend)}</span>
                            <span className="aq-muted" style={{ marginLeft: 4 }}>{abierto ? "▲" : "▼"}</span>
                          </div>
                        </div>

                        {abierto && (
                          <div className="aq-prov-detalle">
                            {g.pendientes.length > 0 && <strong>Pendientes</strong>}
                            {rol === "admin" && g.pendientes.length > 0 && (
                              <div className="aq-fact-acciones" style={{ margin: "8px 0" }}>
                                <label className="aq-check-inline" style={{ marginTop: 0 }}>
                                  <input
                                    type="checkbox"
                                    checked={todasMarcadas}
                                    onChange={(e) => {
                                      const on = e.target.checked;
                                      setSeleccionPago((prev) => {
                                        const n = { ...prev };
                                        g.pendientes.forEach((d) => { n[d.numero_guia] = on; });
                                        return n;
                                      });
                                    }}
                                  />
                                  Seleccionar todas ({g.pendientes.length})
                                </label>
                                {seleccionadas.length > 0 && (
                                  <button
                                    className="aq-btn-sec"
                                    disabled={guardandoPagoMasivo}
                                    onClick={() => marcarPagadasMasivo(seleccionadas)}
                                  >
                                    {guardandoPagoMasivo ? "Guardando…" : `Marcar ${seleccionadas.length} pagadas (${CLP(totalSel)}) sin respaldo`}
                                  </button>
                                )}
                              </div>
                            )}
                            {g.pendientes.map((d, i) => {
                              const ab = Number(d.abonado) || 0;
                              const saldo = d.saldo ?? d.monto;
                              return (
                                <div className="aq-det-line aq-prov-cab" key={"pend" + i} style={{ alignItems: "center", gap: 8 }}>
                                  {rol === "admin" && (
                                    <input
                                      type="checkbox"
                                      checked={!!seleccionPago[d.numero_guia]}
                                      onChange={(e) => setSeleccionPago((prev) => ({ ...prev, [d.numero_guia]: e.target.checked }))}
                                      style={{ width: "auto", flex: "0 0 auto", padding: 0 }}
                                    />
                                  )}
                                  <span style={{ flex: 1 }}>
                                    {g.esCategoria ? `${d.proveedor} · ${d.numero_guia}` : `Guía ${d.numero_guia}`}
                                    {d.arrastre && <span className="aq-deuda-ant">Deuda de {etiquetaMes(d.mes_deuda).toLowerCase()}</span>}
                                    <em className="aq-det-chofer">Generada {d.fecha_deuda_txt} · {d.chofer}{ab > 0 ? ` · Abonado ${CLP(ab)} · Saldo ${CLP(saldo)}` : ""}</em>
                                    <em className="aq-det-chofer">{textoCantProv(d)}</em>
                                  </span>
                                  <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                    {CLP(d.monto)}
                                    <button className="aq-btn-sec" onClick={() => abrirAbono("proveedor", { numero_guia: d.numero_guia, mes: d.mes, proveedor: d.proveedor, chofer: d.chofer, monto: d.monto, abonado: ab, saldo, titulo: d.proveedor })}>Abonar</button>
                                    <button className="aq-btn-sec" onClick={() => { setPagoModal(d); setPagoFoto(null); setErrorPago(""); }}>Marcar pagado</button>
                                    {puedeFine && /fine/i.test(d.proveedor || "") && saldoFineGlobal > 0 && (
                                      <button className="aq-btn-sec" onClick={() => abrirFineModal({ tipo: "credito", titulo: `Pagar compra ${d.numero_guia} con crédito Fine`, compra: d, maximo: Math.min(saldo, saldoFineGlobal), montoSugerido: Math.min(saldo, saldoFineGlobal) })}>Crédito Fine</button>
                                    )}
                                  </span>
                                </div>
                              );
                            })}

                            {g.pagadas.length > 0 && <strong style={{ display: "block", marginTop: 14 }}>Pagadas</strong>}
                            {g.pagadas.map((d, i) => (
                              <div className="aq-det-line aq-prov-fact" key={"pag" + i}>
                                <span>{g.esCategoria ? `${d.proveedor} · ${d.numero_guia}` : `Guía ${d.numero_guia}`}
                                  <em className="aq-det-chofer">
                                    Generada {d.fecha_deuda_txt} · {d.origenPago === "app"
                                      ? `Pagado por ${d.pagado_por || "—"}${d.fecha_pago ? " · " + new Date(d.fecha_pago).toLocaleDateString("es-CL") : ""}`
                                      : d.origenPago === "compra" ? "Pagada al registrar la compra" : "Pagado (DispatchTrack)"}
                                  </em>
                                  <em className="aq-det-chofer">{textoCantProv(d)}</em>
                                </span>
                                <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                  {CLP(d.monto)}
                                  {d.respaldo_path && (
                                    <button className="aq-link" onClick={() => verRespaldo(d.respaldo_path)}>Ver respaldo</button>
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  };
                  return (
                    <>
                      {listaRec.map((g) => tarjetaProv(g, false))}
                      {grupoOtros && (() => {
                        const claveO = "prov-otros";
                        const abiertoO = !!grupoAbierto[claveO];
                        return (
                          <div className="aq-prov-tarjeta" key="otros">
                            <div className="aq-prov-tarjeta-head" onClick={() => setGrupoAbierto((prev) => ({ ...prev, [claveO]: !prev[claveO] }))}>
                              <div className="aq-prov-dona"><span className="aq-prov-otros-ico">⋯</span></div>
                              <div className="aq-prov-tarjeta-info">
                                <strong>Otros proveedores</strong>
                                <span className="aq-muted">{grupoOtros.subgrupos.map((x) => x.proveedor).join(" · ")} · {CLP(grupoOtros.gen)} generado</span>
                              </div>
                              <div className="aq-prov-tarjeta-nums">
                                <span className="aq-prov-num pos">{CLP(grupoOtros.pag)}</span>
                                <span className="aq-prov-num neg">{CLP(grupoOtros.pend)}</span>
                                <span className="aq-muted" style={{ marginLeft: 4 }}>{abiertoO ? "▲" : "▼"}</span>
                              </div>
                            </div>
                            {abiertoO && <div className="aq-prov-detalle aq-prov-sub">{grupoOtros.subgrupos.map((g) => tarjetaProv(g, true))}</div>}
                          </div>
                        );
                      })()}
                    </>
                  );
                  })()}

                  {rol === "admin" && (() => {
                    const hoyYMD = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
                    const vigente = (prov) => {
                      const r = preciosProv.find((x) => x.proveedor === prov && String(x.vigente_desde) <= hoyYMD);
                      return r || null;
                    };
                    const provs = Array.from(new Set([
                      ...deudasProv.map((d) => d.proveedor).filter((p) => p && p !== "Proveedor sin nombre"),
                      ...preciosProv.map((r) => r.proveedor).filter((p) => p !== "*"),
                      ...Object.keys(editPrecio).filter((p) => p !== "*"),
                    ])).sort((a, b) => a.localeCompare(b));
                    const filas = ["*", ...provs];
                    return (
                      <div className="aq-prov-acum">
                        <button className="aq-link" onClick={() => { setVerPreciosProv((v) => !v); setMsgPrecio(""); }}>
                          {verPreciosProv ? "▲" : "▼"} Precios por proveedor
                        </button>
                        {verPreciosProv && (
                          <div style={{ marginTop: 8 }}>
                            <p className="aq-muted" style={{ fontSize: 12, margin: "0 0 8px" }}>
                              La deuda de cada Compra Proveedor se calcula con las cantidades del cierre en DispatchTrack × el precio vigente a la fecha de la compra.
                              Un casillero vacío en un proveedor usa el precio General. Guardar crea una nueva vigencia: las compras anteriores mantienen su precio.
                            </p>
                            {msgPrecio && <div className="aq-muted" style={{ marginBottom: 8, color: "var(--navy)" }}>{msgPrecio}</div>}
                            <div className="aq-precios-prov">
                              <div className="aq-precios-row head">
                                <span>Proveedor</span>
                                {CAMPOS_PRECIO_PROV.map(({ k, label }) => <span key={k}>{label}</span>)}
                                <span>Desde</span>
                                <span></span>
                              </div>
                              {filas.map((prov) => {
                                const v = vigente(prov);
                                const ed = editPrecio[prov];
                                const editando = !!ed;
                                const general = vigente("*");
                                return (
                                  <div className="aq-precios-row" key={prov}>
                                    <strong>{prov === "*" ? "General" : prov}</strong>
                                    {CAMPOS_PRECIO_PROV.map(({ k }) => (
                                      editando ? (
                                        <input key={k} type="number" min="0" inputMode="numeric" value={ed[k] ?? ""}
                                          placeholder={prov === "*" ? "" : String(general?.[k] ?? PRECIO_BASE_PROV[k])}
                                          onChange={(e) => setEditPrecio((p) => ({ ...p, [prov]: { ...p[prov], [k]: e.target.value } }))} />
                                      ) : (
                                        <span key={k} className={v && v[k] != null ? "" : "aq-muted"}>
                                          {v && v[k] != null ? CLP(v[k]) : (prov === "*" ? CLP(PRECIO_BASE_PROV[k]) : "general")}
                                        </span>
                                      )
                                    ))}
                                    {editando ? (
                                      <input type="date" value={ed.vigente_desde || hoyYMD}
                                        onChange={(e) => setEditPrecio((p) => ({ ...p, [prov]: { ...p[prov], vigente_desde: e.target.value } }))} />
                                    ) : (
                                      <span className="aq-muted">{v ? String(v.vigente_desde).split("-").reverse().join("-") : "—"}</span>
                                    )}
                                    <span style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                                      {editando ? (
                                        <>
                                          <button className="aq-btn-sec" disabled={guardandoPrecio === prov} onClick={() => guardarPrecioProv(prov)}>
                                            {guardandoPrecio === prov ? "Guardando…" : "Guardar"}
                                          </button>
                                          <button className="aq-link" onClick={() => setEditPrecio((p) => { const n = { ...p }; delete n[prov]; return n; })}>Cancelar</button>
                                        </>
                                      ) : (
                                        <button className="aq-btn-sec" onClick={() => {
                                          const ini = {};
                                          CAMPOS_PRECIO_PROV.forEach(({ k }) => { ini[k] = v && v[k] != null ? String(v[k]) : (prov === "*" ? String(PRECIO_BASE_PROV[k]) : ""); });
                                          ini.vigente_desde = hoyYMD;
                                          setEditPrecio((p) => ({ ...p, [prov]: ini }));
                                          setMsgPrecio("");
                                        }}>Editar</button>
                                      )}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                            <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center" }}>
                              <input type="text" placeholder="Agregar proveedor (nombre igual que en DispatchTrack, ej. Cubita)" value={nuevoProvPrecio}
                                onChange={(e) => setNuevoProvPrecio(e.target.value)} style={{ flex: 1 }} />
                              <button className="aq-btn-sec" disabled={!nuevoProvPrecio.trim()} onClick={() => {
                                const n = nuevoProvPrecio.trim();
                                setEditPrecio((p) => ({ ...p, [n]: { vigente_desde: hoyYMD } }));
                                setNuevoProvPrecio("");
                              }}>Agregar</button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="aq-prov-acum">
                    <button className="aq-link" onClick={() => setVerAcumProv((v) => !v)}>
                      {verAcumProv ? "▲" : "▼"} Acumulado últimos 12 meses (referencial)
                    </button>
                    {verAcumProv && (
                      <div style={{ marginTop: 8 }}>
                        <div className="aq-desglose" style={{ marginBottom: 10 }}>
                          <div className="aq-desglose-row"><span>Generado (12 meses)</span><strong>{CLP(acumGen)}</strong></div>
                          <div className="aq-desglose-row"><span>Pagado / abonado</span><strong className="pos">{CLP(acumGen - acumSaldo)}</strong></div>
                          <div className="aq-desglose-row total"><span>Saldo pendiente total</span><strong className="neg">{CLP(acumSaldo)}</strong></div>
                        </div>
                        {filasMes.map((f) => (
                          <div className="aq-det-line" key={f.mes} style={{ alignItems: "center" }}>
                            <button className="aq-link" onClick={() => setMesProv(f.mes)}>{etiquetaMes(f.mes)}</button>
                            <span style={{ display: "flex", gap: 14, fontSize: 13 }}>
                              <span className="aq-muted">Generado {CLP(f.gen)}</span>
                              <span style={{ color: "var(--ok)" }}>Pagado {CLP(f.pag)}</span>
                              <span style={{ color: f.saldo > 0 ? "var(--bad)" : "var(--muted)" }}>Saldo {CLP(f.saldo)}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </section>
        )}

        {/* ===================== FACTURAS POR EMITIR (admin/operador) ===================== */}
        {credsListas && vista === "facturas" && (rol === "admin" || rol === "operador") && (
          <section className="aq-card">
            <div className="aq-modal-head" style={{ marginBottom: 8 }}>
              <div>
                <h2 style={{ margin: 0 }}>Facturas por emitir</h2>
                <span className="aq-muted">Agrupado por RUT de facturación (junta los locales de una misma empresa) · pedidos cerrados subestado Venta con Tipo de Documento = Factura (últimos 6 meses).</span>
              </div>
              <button className="aq-btn-sec" onClick={cargarFacturasPend} disabled={cargandoFact}>↻ Actualizar</button>
            </div>

            <div className="aq-search" style={{ marginBottom: 8 }}>
              <input
                placeholder="Buscar por cliente, RUT o guía…"
                value={buscarFact}
                onChange={(e) => setBuscarFact(e.target.value)}
              />
            </div>

            {errorFact && <div className="aq-error" style={{ marginBottom: 8 }}>{errorFact}</div>}
            {errorCob && <div className="aq-result bad" style={{ marginBottom: 8 }}>{errorCob}</div>}
            {okCob && <div className="aq-result ok" style={{ marginBottom: 8 }}>{okCob}</div>}
            {cargandoFact && <p className="aq-muted">Cargando facturas…</p>}

            {!cargandoFact && facturasPend && (() => {
              // Facturas ya emitidas de pedidos que aún no se despachan: aquí se
              // registra el pago cuando el cliente paga por adelantado.
              const q = buscarFact.trim().toLowerCase();
              const anticipadas = facturasPend.filter((f) => f.anticipada && f.numero_documento_emitido && !f.cobro_incobrable && !f.consume_plan)
                .filter((f) => !q || String(f.numero_guia).toLowerCase().includes(q) || String(f.numero_documento_emitido).includes(q) || (clientePorId[f.cliente_id]?.nombre || "").toLowerCase().includes(q));
              if (!anticipadas.length) return null;
              // De la última emitida a la más antigua.
              const numDoc = (f) => Number(String(f.numero_documento_emitido).replace(/\D/g, "")) || 0;
              anticipadas.sort((x, y) => (new Date(y.documento_emitido_en || 0) - new Date(x.documento_emitido_en || 0)) || (numDoc(y) - numDoc(x)));
              return (
                <div className="aq-fact-grupo" style={{ marginBottom: 12 }}>
                  <div className="aq-det-line aq-prov-cab"><strong>Facturadas antes del despacho</strong></div>
                    <div className="aq-fact-detalle">
                      {anticipadas.map((f) => (
                        <div key={"ant-" + f.numero_guia}>
                          <div className="aq-det-line aq-prov-fact">
                            <span>
                              {clientePorId[f.cliente_id]?.nombre || "Cliente"}
                              <em className="aq-det-chofer">Guía {f.numero_guia} · Factura {f.numero_documento_emitido}{f.documento_emitido_en ? " · " + new Date(f.documento_emitido_en).toLocaleDateString("es-CL") : ""}</em>
                            </span>
                            <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                              {CLP(f.monto_total || f.monto)}
                              {f.documento_emitido_url && <button className="aq-link" onClick={() => verDocumentoEmitido(f.documento_emitido_url)}>Ver PDF</button>}
                            </span>
                          </div>
                          {renderPagoAnticipado(f)}
                        </div>
                      ))}
                    </div>
                </div>
              );
            })()}
            {!cargandoFact && facturasPend && facturasPend.length === 0 && (
              <p className="aq-muted">No hay pedidos con Factura pendiente en el período.</p>
            )}

            {!cargandoFact && facturasPend && facturasPend.length > 0 && (() => {
              // Agrupamos por RUT de facturación: una misma empresa con varios locales
              // (clientes distintos en la base) queda en un solo grupo y puede recibir
              // una sola factura. Sin RUT, se agrupa por cliente como antes.
              const normRut = (r) => String(r || "").replace(/[^0-9kK]/g, "").toUpperCase();
              const grupos = {};
              facturasPend.forEach((f) => {
                const rutN = normRut(f.rutFactura || clientePorId[f.cliente_id]?.rut);
                const key = rutN ? "rut-" + rutN : "cli-" + (f.cliente_id || "sc");
                if (!grupos[key]) grupos[key] = { key, cliente_id: f.cliente_id, guias: [] };
                grupos[key].guias.push(f);
              });
              const nombreCorto = (c) => String(c?.nombre || "Cliente").split("/")[0].trim();
              const lista = Object.values(grupos).map((g) => {
                const cli = clientePorId[g.cliente_id];
                const clienteIds = [...new Set(g.guias.map((f) => f.cliente_id))];
                const varios = clienteIds.length > 1;
                const pend = g.guias.filter((f) => !f.numero_documento_emitido && !f.factura_no_requerida && !f.factura_diferida);
                const dif = g.guias.filter((f) => !f.numero_documento_emitido && !f.factura_no_requerida && f.factura_diferida);
                const noReq = g.guias.filter((f) => f.factura_no_requerida);
                const emit = g.guias.filter((f) => f.numero_documento_emitido);
                const maxDias = pend.length ? Math.max(...pend.map((f) => f.dias)) : 0;
                const totalPend = [...pend, ...dif].reduce((s, f) => s + f.monto, 0);
                const rut = g.guias.find((f) => f.rutFactura)?.rutFactura || cli?.rut || "";
                const nombre = varios ? nombreCorto(cli) : (cli?.nombre || "Cliente");
                const nombresTodos = clienteIds.map((id) => clientePorId[id]?.nombre || "").join(" ");
                return { key: g.key, cliente_id: g.cliente_id, nombre, nombresTodos, varios, nLocales: clienteIds.length, rut, pend, dif, noReq, emit, maxDias, totalPend };
              });
              lista.sort((a, b) => (b.pend.length > 0) - (a.pend.length > 0) || b.maxDias - a.maxDias);

              const q = buscarFact.trim().toLowerCase();
              const listaFiltrada = !q ? lista : lista.filter((g) =>
                g.nombre.toLowerCase().includes(q) ||
                g.nombresTodos.toLowerCase().includes(q) ||
                (g.rut || "").toLowerCase().includes(q) ||
                [...g.pend, ...g.dif, ...g.noReq, ...g.emit].some((f) => String(f.numero_guia).toLowerCase().includes(q))
              );

              const conPendientes = listaFiltrada.filter((g) => g.pend.length || g.dif.length);
              const soloResueltos = listaFiltrada.filter((g) => g.emit.length || g.noReq.length);

              if (!conPendientes.length && !soloResueltos.length) {
                return <p className="aq-muted">{q ? "Sin resultados para la búsqueda." : "No hay pedidos con Factura pendiente en el período."}</p>;
              }
              return (
                <>
                  {conPendientes.map((g) => {
                    const claveG = "fact-" + g.key;
                    const abierto = !!grupoAbierto[claveG];
                    const guiasPend = g.pend.map((f) => f.numero_guia);
                    const guiasAccion = [...guiasPend, ...g.dif.map((f) => f.numero_guia)];
                    const clave = guiasAccion.join(",");
                    const modoInd = facturaModo[claveG] === "individual" && guiasAccion.length > 1;
                    const cls = g.maxDias >= 5 ? "bad" : g.maxDias >= 2 ? "warn" : "ok";
                    return (
                      <div className="aq-fact-grupo" key={g.key}>
                        <div className="aq-det-line aq-prov-cab aq-fact-head" onClick={() => setGrupoAbierto((prev) => ({ ...prev, [claveG]: !prev[claveG] }))}>
                          <span>
                            {g.nombre}{g.rut ? " · " + g.rut : ""}
                            <em className="aq-det-chofer">
                              {g.varios ? `${g.nLocales} locales · ` : ""}{g.pend.length + g.dif.length} pedido(s){g.dif.length ? ` · ${g.dif.length} a cierre de mes` : ""} · {CLP(g.totalPend)}
                            </em>
                          </span>
                          <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                            {g.pend.length > 0 && <span className={"aq-badge " + cls}>{g.maxDias} día(s)</span>}
                            <span className="aq-muted">{abierto ? "▲" : "▼"}</span>
                          </span>
                        </div>

                        {abierto && (
                          <div className="aq-fact-detalle">
                            {guiasAccion.length > 1 && (
                              <div className="aq-fact-modo">
                                <span className="aq-muted">Emitir:</span>
                                <button
                                  className={"aq-btn-sec" + (modoInd ? "" : " on")}
                                  onClick={() => setFacturaModo((prev) => ({ ...prev, [claveG]: "todos" }))}
                                >
                                  Una factura por todos
                                </button>
                                <button
                                  className={"aq-btn-sec" + (modoInd ? " on" : "")}
                                  onClick={() => setFacturaModo((prev) => ({ ...prev, [claveG]: "individual" }))}
                                >
                                  Pedido por pedido
                                </button>
                              </div>
                            )}
                            {[...g.pend, ...g.dif].map((f) => {
                              const cg = String(f.numero_guia);
                              return (
                              <div key={f.numero_guia}>
                              <div className="aq-det-line aq-prov-fact">
                                <span>
                                  Guía {f.numero_guia}{f.factura_diferida ? " · A cierre de mes" : ""}
                                  {g.varios && <em className="aq-det-chofer">{clientePorId[f.cliente_id]?.nombre || "Cliente"}</em>}
                                  {f.anticipada && <span className="aq-badge" style={{ marginLeft: 6 }}>Inmediata</span>}
                                  <em className="aq-det-chofer">{f.dias} día(s){f.anticipada && f.creadoEn ? ` · Pedido: ${f.creadoEn.toLocaleDateString("es-CL")}` : ""}{f.gestionadoEn ? ` · Gestión: ${f.gestionadoEn.toLocaleDateString("es-CL")}` : ""}{f.numeroRef ? ` · Ref. chofer: ${f.numeroRef}` : ""}</em>
                                </span>
                                <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                  {CLP(f.monto)}
                                  {f.factura_diferida && (
                                    <button className="aq-link" onClick={() => deshacerFacturaDiferida(f.numero_guia)}>Deshacer diferido</button>
                                  )}
                                </span>
                              </div>
                              {renderPagoAnticipado(f)}
                              {modoInd && (
                                <div className="aq-fact-acciones aq-fact-ind">
                                  <input
                                    type="text"
                                    placeholder="N° documento"
                                    value={facturaInputs[cg] ?? ""}
                                    onChange={(e) => setFacturaInputs((prev) => ({ ...prev, [cg]: e.target.value }))}
                                    style={{ width: 130 }}
                                  />
                                  <input
                                    type="file"
                                    accept="application/pdf"
                                    title="PDF de la factura de este pedido (opcional)"
                                    onChange={(e) => setFacturaArchivos((prev) => ({ ...prev, [cg]: e.target.files?.[0] || null }))}
                                  />
                                  <button
                                    className="aq-btn-sec"
                                    disabled={guardandoFacturaGuia === cg || !(facturaInputs[cg] || "").trim()}
                                    onClick={() => guardarDocumentoEmitidoGrupo([f.numero_guia], facturaInputs[cg], facturaArchivos[cg])}
                                  >
                                    {guardandoFacturaGuia === cg ? "Guardando…" : "Guardar"}
                                  </button>
                                </div>
                              )}
                              </div>
                              );
                            })}

                            <div className="aq-fact-acciones">
                              {!modoInd && (<>
                              <input
                                type="text"
                                placeholder="N° documento"
                                value={facturaInputs[clave] ?? ""}
                                onChange={(e) => setFacturaInputs((prev) => ({ ...prev, [clave]: e.target.value }))}
                                style={{ width: 130 }}
                              />
                              <input
                                type="file"
                                accept="application/pdf"
                                title="PDF del documento emitido (opcional)"
                                onChange={(e) => setFacturaArchivos((prev) => ({ ...prev, [clave]: e.target.files?.[0] || null }))}
                              />
                              <label className="aq-muted" style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 4 }}>
                                OC (PDF, opcional)
                                <input
                                  type="file"
                                  accept="application/pdf"
                                  title="Orden de compra del cliente: se adjunta al correo junto a la factura"
                                  onChange={(e) => setFacturaOcArchivos((prev) => ({ ...prev, [clave]: e.target.files?.[0] || null }))}
                                />
                              </label>
                              <button
                                className="aq-btn-sec"
                                disabled={guardandoFacturaGuia === clave || !(facturaInputs[clave] || "").trim()}
                                onClick={() => guardarDocumentoEmitidoGrupo(guiasAccion, facturaInputs[clave], facturaArchivos[clave], facturaOcArchivos[clave])}
                              >
                                {guardandoFacturaGuia === clave ? "Guardando…" : (guiasAccion.length > 1 ? `Guardar para los ${guiasAccion.length} pedidos` : "Guardar")}
                              </button>
                              </>)}
                              {guiasPend.length > 0 && (
                                <button className="aq-link" onClick={() => marcarFacturaDiferidaGrupo(guiasPend)}>Emitir al cierre de mes</button>
                              )}
                              <button className="aq-link" onClick={() => marcarFacturaNoRequeridaGrupo(guiasAccion)}>No requiere factura</button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {(() => {
                    // Emitidas: lista abierta, de la última emitida a la más antigua,
                    // con registro de pago en cada factura. Las facturadas antes del
                    // despacho ya salen en su propio bloque arriba.
                    const numDoc = (f) => Number(String(f.numero_documento_emitido).replace(/\D/g, "")) || 0;
                    const emitidas = listaFiltrada.flatMap((g) => g.emit.map((f) => ({ ...f, _varios: g.varios })))
                      .filter((f) => !f.anticipada)
                      .sort((x, y) => (new Date(y.documento_emitido_en || 0) - new Date(x.documento_emitido_en || 0)) || (numDoc(y) - numDoc(x)));
                    const noReq = listaFiltrada.flatMap((g) => g.noReq);
                    if (!emitidas.length && !noReq.length) return null;
                    return (
                      <div className="aq-fact-grupo" style={{ marginTop: 14 }}>
                        <div className="aq-det-line aq-prov-cab"><strong>Emitidas</strong></div>
                        <div className="aq-fact-detalle">
                          {emitidas.map((f) => (
                            <div key={"em-" + f.numero_guia}>
                              <div className="aq-det-line aq-prov-fact">
                                <span>
                                  {clientePorId[f.cliente_id]?.nombre || "Cliente"}
                                  <em className="aq-det-chofer">Guía {f.numero_guia} · Factura {f.numero_documento_emitido}{f.documento_emitido_en ? " · " + new Date(f.documento_emitido_en).toLocaleDateString("es-CL") : ""}</em>
                                </span>
                                <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                  {CLP(f.monto)}
                                  {f.documento_emitido_url && <button className="aq-link" onClick={() => verDocumentoEmitido(f.documento_emitido_url)}>Ver PDF</button>}
                                  <button className="aq-link" onClick={() => deshacerDocumentoEmitido(f.numero_guia)}>Deshacer</button>
                                </span>
                              </div>
                              {renderPagoAnticipado(f, true)}
                            </div>
                          ))}
                          {noReq.map((f) => (
                            <div className="aq-det-line aq-prov-fact" key={"nr" + f.numero_guia}>
                              <span>{clientePorId[f.cliente_id]?.nombre || "Cliente"}<em className="aq-det-chofer">Guía {f.numero_guia} · Marcada sin factura requerida</em></span>
                              <button className="aq-link" onClick={() => deshacerFacturaNoRequerida(f.numero_guia)}>Deshacer</button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </>
              );
            })()}
          </section>
        )}

        {/* ===================== BIDONES PENDIENTES DE RETIRO (admin/operador) ===================== */}
        {/* ===================== PEDIDOS SUMUP ===================== */}
        {credsListas && session && asistenteHabilitado(rol) && <Asistente />}
        {credsListas && session && esOrbital && vista !== "nuevo" && vista !== "confirmacion" && <BotonNuevoPedido onClick={() => setVista("nuevo")} />}

        {credsListas && esOrbital && vista === "hub" && (
          <InicioOrbital
            nombre={distChofer || "César"}
            avisos={{
              facturas: factPendGuias.size,
              boletas: boletasPendLista.length,
              sumup: sumupPorValidar.length,
              cobranzas: cobResumen.pendCount,
              bidones: bidonesPend ? bidonesPend.filter((b) => !b.bidones_retirados_en).reduce((s, b) => s + b.cantidad, 0) : 0,
            }}
            meta={metaHub}
            onIr={irDesdeHub}
            onClasico={() => { setLayout("clasico"); setVista("inicio"); }}
            onSalir={cerrarSesion}
          />
        )}

        {credsListas && vista === "compras" && (rol === "admin" || rol === "operador") && (
          <section className="aq-efch-wrap"><EfectivoChoferes caja={cajaHoy} cargando={cargandoCajaHoy} onActualizar={cargarCajaHoy} onDetalle={() => setPopEfectivo(true)} CLP={CLP} /></section>
        )}
        {credsListas && vista === "planes" && rol !== "distribuidor" && (
          <Planes rol={rol} />
        )}
        {credsListas && vista === "habitos" && habitosHabilitado(rol) && (
          <Habitos />
        )}
        {credsListas && vista === "compras" && (
          <Compras rol={rol} perfilNombre={perfilNombre} distChofer={distChofer} CLP={CLP} />
        )}

        {credsListas && vista === "sumup" && (rol === "admin" || rol === "operador") && (() => {
          const prodPorCod = {};
          productos.forEach((p) => { prodPorCod[p.codigo] = p; });
          const fechaTxt = (iso) => iso ? new Date(iso).toLocaleString("es-CL", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Santiago" }) : "";
          const historial = (sumupPre || []).filter((p) => p.estado !== "por_validar").slice(0, 25);
          const etiquetaEstado = { aceptado: ["ok", "Aceptado"], rechazado: ["bad", "Rechazado"], ya_cargado: ["warn", "Ya cargado a mano"] };
          return (
            <section className="aq-card">
              <div className="aq-modal-head" style={{ marginBottom: 8 }}>
                <div>
                  <h2 style={{ margin: 0 }}>Pedidos SumUp por validar</h2>
                  <span className="aq-muted">Entran solos desde la tienda en línea. Elige chofer y fecha: al aceptar se crea el pedido AQ (pagado, boleta) y se envía a DispatchTrack.</span>
                </div>
                <button className="aq-btn-sec" onClick={cargarSumup} disabled={cargandoSumup}>↻ Actualizar</button>
              </div>

              {errorSumup && <div className="aq-error" style={{ marginBottom: 8 }}>{errorSumup}</div>}
              {sumupMsg && <div className={sumupMsg.ok ? "aq-sumup-ok" : "aq-error"} style={{ marginBottom: 10 }}>{sumupMsg.msg}</div>}
              {cargandoSumup && !sumupPre && <p className="aq-muted">Cargando pedidos SumUp…</p>}
              {sumupPre && sumupPorValidar.length === 0 && <p className="aq-muted">No hay pedidos SumUp pendientes. 🎉</p>}

              {sumupPorValidar.map((pp) => {
                const f = sumupForm(pp);
                const cli = f.clienteId ? clientePorId[f.clienteId] : null;
                const doms = f.clienteId ? todosDomicilios.filter((d) => d.cliente_id === f.clienteId) : [];
                const totalItems = f.items.reduce((s, i) => s + (Number(i.cantidad) || 0) * (Number(i.precio_unit) || 0), 0);
                const busq = (f.buscar || "").trim().toLowerCase();
                const busqDig = busq.replace(/\D/g, "");
                const resultados = !cli && busq.length >= 3
                  ? clientes.filter((c) => (c.nombre || "").toLowerCase().includes(busq)
                      || (busqDig.length >= 4 && String(c.telefono || "").replace(/\D/g, "").includes(busqDig))
                      || (c.codigo_cliente || "").toLowerCase() === busq).slice(0, 8)
                  : [];
                const enProceso = sumupProc === pp.id;
                return (
                  <div className="aq-sumup-card" key={pp.id}>
                    <div className="aq-sumup-head">
                      <div>
                        <strong>SumUp #{pp.sumup_numero}</strong>
                        <span className="aq-muted" style={{ marginLeft: 8 }}>{fechaTxt(pp.fecha_pedido)}</span>
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <span className={"aq-badge " + (pp.pagado ? "ok" : "bad")}>{pp.pagado ? "Pagado" : (pp.forma_pago || "Pago no confirmado")}</span>
                        {pp.sumup_url && <a href={pp.sumup_url} target="_blank" rel="noreferrer" className="aq-link" style={{ textDecoration: "underline" }}>Ver en SumUp ↗</a>}
                      </div>
                    </div>

                    <div className="aq-sumup-grid">
                      <div>
                        <div className="aq-sumup-lbl">Datos en SumUp</div>
                        <div>{pp.cliente_nombre}</div>
                        <div className="aq-muted">{[pp.cliente_telefono, pp.cliente_email].filter(Boolean).join(" · ")}</div>
                        <div className="aq-muted">{[pp.direccion, pp.comuna].filter(Boolean).join(", ")}</div>
                        <div className="aq-muted">{(pp.items_sumup || []).map((i) => `${i.cantidad} × ${i.nombre}`).join(" · ")} · Total SumUp {CLP(pp.total)}</div>
                      </div>

                      <div>
                        <div className="aq-sumup-lbl">Cliente Aquatrisq</div>
                        {cli ? (
                          <>
                            <div>
                              <strong>{cli.nombre}</strong> <span className="aq-muted">({cli.codigo_cliente})</span>
                              {f.clienteId === pp.cliente_id && pp.match_metodo && pp.match_metodo !== "sin_match" && (
                                <em className="aq-det-chofer">encontrado por {pp.match_metodo === "telefono" ? "teléfono" : pp.match_metodo === "email" ? "correo" : "dirección"}</em>
                              )}
                            </div>
                            <select value={f.domicilioId} onChange={(e) => setSumupForm(pp, { domicilioId: e.target.value })} style={{ marginTop: 6, width: "100%" }}>
                              {!doms.some((d) => d.id === f.domicilioId) && <option value="">Elige domicilio…</option>}
                              {doms.map((d) => <option key={d.id} value={d.id}>{[d.direccion, d.comuna].filter(Boolean).join(", ")}{d.es_principal ? " (principal)" : ""}</option>)}
                            </select>
                            {pp.cliente_email && /^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i.test(pp.cliente_email.trim())
                              && pp.cliente_email.trim().toLowerCase() !== String(cli.email || "").trim().toLowerCase() && (
                              <div className="aq-sumup-mail">
                                ✉ Al aceptar, su correo se actualiza a <strong>{pp.cliente_email.trim().toLowerCase()}</strong>
                                {cli.email ? <span className="aq-muted"> (antes: {cli.email})</span> : null}
                              </div>
                            )}
                            <button className="aq-link-btn" onClick={() => setSumupForm(pp, { clienteId: "", domicilioId: "", buscar: "" })}>Cambiar cliente</button>
                          </>
                        ) : (
                          <>
                            <div className="aq-error" style={{ marginBottom: 6 }}>No se encontró el cliente. Búscalo por nombre o teléfono; si es nuevo, créalo en Clientes y luego elígelo aquí.</div>
                            <input type="text" placeholder="Buscar cliente…" value={f.buscar} onChange={(e) => setSumupForm(pp, { buscar: e.target.value })} style={{ width: "100%" }} />
                            {resultados.map((c) => (
                              <button key={c.id} className="aq-sumup-res" onClick={() => {
                                const dPrin = todosDomicilios.filter((d) => d.cliente_id === c.id).sort((a, b) => (b.es_principal ? 1 : 0) - (a.es_principal ? 1 : 0))[0];
                                setSumupForm(pp, { clienteId: c.id, domicilioId: dPrin?.id || "", buscar: "" });
                              }}>
                                {c.nombre} <span className="aq-muted">· {c.codigo_cliente}{c.telefono ? " · " + c.telefono : ""}</span>
                              </button>
                            ))}
                          </>
                        )}
                        {pp.alerta_cliente && f.clienteId === pp.cliente_id && <div className="aq-error" style={{ marginTop: 6 }}>⚠ {pp.alerta_cliente}</div>}
                      </div>
                    </div>

                    <div className="aq-sumup-lbl" style={{ marginTop: 10 }}>Productos a cargar</div>
                    {pp.requiere_revision_items && <div className="aq-error" style={{ marginBottom: 6 }}>Hay productos de SumUp sin equivalencia en Aquatrisq: elige el producto en cada línea.</div>}
                    {f.items.map((it, idx) => (
                      <div className="aq-sumup-item" key={idx}>
                        <select value={it.codigo} onChange={(e) => {
                          const items = f.items.map((x, j) => j === idx ? { ...x, codigo: e.target.value, precio_unit: x.precio_unit || prodPorCod[e.target.value]?.precio_lista || 0 } : x);
                          setSumupForm(pp, { items });
                        }}>
                          <option value="">Elige producto…</option>
                          {productos.map((p) => <option key={p.id} value={p.codigo}>{p.nombre}</option>)}
                        </select>
                        <input type="number" min="1" value={it.cantidad} onChange={(e) => setSumupForm(pp, { items: f.items.map((x, j) => j === idx ? { ...x, cantidad: e.target.value } : x) })} title="Cantidad" />
                        <input type="number" min="0" value={it.precio_unit} onChange={(e) => setSumupForm(pp, { items: f.items.map((x, j) => j === idx ? { ...x, precio_unit: e.target.value } : x) })} title="Precio unitario" />
                        <span className="aq-sumup-sub">{CLP((Number(it.cantidad) || 0) * (Number(it.precio_unit) || 0))}</span>
                        <button className="aq-link-btn" onClick={() => setSumupForm(pp, { items: f.items.filter((_, j) => j !== idx) })} title="Quitar línea">✕</button>
                        {it.origen && <em className="aq-det-chofer" style={{ gridColumn: "1 / -1" }}>de SumUp: {it.origen}</em>}
                      </div>
                    ))}
                    <div className="aq-sumup-total">
                      <button className="aq-link-btn" onClick={() => setSumupForm(pp, { items: [...f.items, { codigo: "", cantidad: 1, precio_unit: 0, origen: "" }] })}>+ Agregar línea</button>
                      <span>Monto del pedido: <strong>{CLP(totalItems)}</strong>{pp.envio ? <span className="aq-muted"> (sin envío {CLP(pp.envio)})</span> : null}</span>
                    </div>

                    <div className="aq-sumup-grid" style={{ marginTop: 10 }}>
                      <div>
                        <div className="aq-sumup-lbl">Chofer</div>
                        <select value={f.chofer} onChange={(e) => setSumupForm(pp, { chofer: e.target.value })} style={{ width: "100%" }}>
                          <option value="">Elige chofer…</option>
                          {CHOFERES.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                      <div>
                        <div className="aq-sumup-lbl">Entrega</div>
                        <div className="aq-seg">
                          {[["hoy", "Hoy"], ["manana", "Mañana"], ["otra", "Otra fecha"]].map(([k, t]) => (
                            <button key={k} className={f.dia === k ? "on" : ""} onClick={() => setSumupForm(pp, { dia: k })}>{t}</button>
                          ))}
                        </div>
                        <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap", alignItems: "center" }}>
                          {f.dia === "otra" && <input type="date" value={f.fecha} min={ymdLocal(new Date())} onChange={(e) => setSumupForm(pp, { fecha: e.target.value })} />}
                          <input type="time" value={f.desde} onChange={(e) => setSumupForm(pp, { desde: e.target.value })} />
                          <span className="aq-muted">a</span>
                          <input type="time" value={f.hasta} onChange={(e) => setSumupForm(pp, { hasta: e.target.value })} />
                        </div>
                      </div>
                    </div>

                    {!f.rechazando ? (
                      <div className="aq-fact-acciones">
                        <button className="aq-btn aq-btn-auto" disabled={enProceso} onClick={() => aceptarSumup(pp)}>
                          {enProceso ? "Creando pedido…" : "Aceptar y crear pedido"}
                        </button>
                        <button className="aq-btn-sec" disabled={enProceso} onClick={() => setSumupForm(pp, { rechazando: true })}>Rechazar</button>
                      </div>
                    ) : (
                      <div className="aq-fact-acciones">
                        <input type="text" placeholder="Motivo (ej: duplicado, sin cobertura, anulado por el cliente)" value={f.motivo} onChange={(e) => setSumupForm(pp, { motivo: e.target.value })} style={{ flex: 1, minWidth: 220 }} />
                        <button className="aq-btn-sec aq-btn-danger" disabled={enProceso} onClick={() => rechazarSumup(pp)}>Confirmar rechazo</button>
                        <button className="aq-link-btn" onClick={() => setSumupForm(pp, { rechazando: false })}>Volver</button>
                      </div>
                    )}
                  </div>
                );
              })}

              {historial.length > 0 && (
                <>
                  <h3 style={{ margin: "18px 0 6px" }}>Últimos procesados</h3>
                  {historial.map((pp) => {
                    const [cls, txtE] = etiquetaEstado[pp.estado] || ["warn", pp.estado];
                    return (
                      <div className="aq-det-line" key={pp.id}>
                        <span>
                          SumUp #{pp.sumup_numero} · {pp.cliente_nombre}
                          <em className="aq-det-chofer">
                            {pp.pedido?.numero_guia ? `Pedido ${pp.pedido.numero_guia}` : ""}
                            {pp.chofer ? ` · ${pp.chofer}` : ""}
                            {pp.fecha_entrega ? ` · entrega ${pp.fecha_entrega.split("-").reverse().join("-")}` : ""}
                            {pp.motivo_rechazo ? ` · ${pp.motivo_rechazo}` : ""}
                            {pp.validado_por ? ` · por ${pp.validado_por}` : ""}
                          </em>
                        </span>
                        <span className={"aq-badge " + cls}>{txtE}</span>
                      </div>
                    );
                  })}
                </>
              )}
            </section>
          );
        })()}

        {credsListas && vista === "boletas" && (rol === "admin" || rol === "operador") && (() => {
          const todas = (docsInm || []).filter((d) => d.tipo_documento === "boleta");
          const q = buscarBol.trim().toLowerCase();
          const coincide = (d) => !q
            || (clientePorId[d.cliente_id]?.nombre || "").toLowerCase().includes(q)
            || String(d.numero_guia).toLowerCase().includes(q)
            || String(d.numero_documento_emitido || "").toLowerCase().includes(q);
          const pend = todas.filter((d) => pendDoc(d) && coincide(d)).sort((a, b) => b.dias - a.dias);
          const resueltas = todas.filter((d) => !pendDoc(d) && coincide(d))
            .sort((a, b) => new Date(b.documento_emitido_en || b.created_at) - new Date(a.documento_emitido_en || a.created_at))
            .slice(0, 30);
          return (
          <section className="aq-card">
            <div className="aq-modal-head" style={{ marginBottom: 8 }}>
              <div>
                <h2 style={{ margin: 0 }}>Boletas por emitir</h2>
                <span className="aq-muted">Pedidos donde el cliente pidió la boleta al hacer el pedido. Aparecen apenas se ingresa el pedido, sin esperar a DispatchTrack.</span>
              </div>
              <button className="aq-btn-sec" onClick={cargarDocsInm} disabled={cargandoBol}>↻ Actualizar</button>
            </div>
            <input
              type="search"
              placeholder="Buscar cliente, guía o N° boleta"
              value={buscarBol}
              onChange={(e) => setBuscarBol(e.target.value)}
              style={{ width: "100%", marginBottom: 10 }}
            />
            {errorFact && <div className="aq-error" style={{ marginBottom: 8 }}>{errorFact}</div>}
            {cargandoBol && docsInm === null && <p className="aq-muted">Cargando boletas…</p>}
            {docsInm && !pend.length && <p className="aq-muted">{q ? "Sin resultados para la búsqueda." : "No hay boletas pendientes de emitir."}</p>}

            {pend.map((d) => {
              const cg = String(d.numero_guia);
              const cli = clientePorId[d.cliente_id];
              const cls = d.dias >= 2 ? "bad" : d.dias >= 1 ? "warn" : "ok";
              return (
                <div className="aq-fact-grupo" key={d.id}>
                  <div className="aq-det-line aq-prov-cab">
                    <span>
                      {cli?.nombre || "Cliente"}
                      <em className="aq-det-chofer">Guía {d.numero_guia} · Pedido: {new Date(d.created_at).toLocaleDateString("es-CL")}</em>
                    </span>
                    <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      {CLP(Number(d.monto_total) || 0)}
                      <span className={"aq-badge " + cls}>{d.dias} día(s)</span>
                    </span>
                  </div>
                  <div className="aq-fact-acciones">
                    <input
                      type="text"
                      placeholder="N° boleta"
                      value={facturaInputs[cg] ?? ""}
                      onChange={(e) => setFacturaInputs((prev) => ({ ...prev, [cg]: e.target.value }))}
                      style={{ width: 130 }}
                    />
                    <input
                      type="file"
                      accept="application/pdf"
                      title="PDF de la boleta (opcional)"
                      onChange={(e) => setFacturaArchivos((prev) => ({ ...prev, [cg]: e.target.files?.[0] || null }))}
                    />
                    <button
                      className="aq-btn-sec"
                      disabled={guardandoFacturaGuia === cg || !(facturaInputs[cg] || "").trim()}
                      onClick={() => guardarDocumentoEmitidoGrupo([d.numero_guia], facturaInputs[cg], facturaArchivos[cg])}
                    >
                      {guardandoFacturaGuia === cg ? "Guardando…" : "Guardar"}
                    </button>
                    <button className="aq-link" onClick={() => marcarFacturaNoRequeridaGrupo([d.numero_guia], "boleta")}>No requiere boleta</button>
                  </div>
                </div>
              );
            })}

            {resueltas.length > 0 && (
              <>
                <h3 style={{ marginTop: 18 }}>Emitidas recientemente</h3>
                {resueltas.map((d) => (
                  <div className="aq-det-line aq-prov-fact" key={d.id}>
                    <span>
                      {clientePorId[d.cliente_id]?.nombre || "Cliente"}
                      <em className="aq-det-chofer">
                        Guía {d.numero_guia}
                        {d.numero_documento_emitido ? ` · Boleta N° ${d.numero_documento_emitido}` : " · No requiere boleta"}
                        {d.documento_emitido_en ? ` · ${new Date(d.documento_emitido_en).toLocaleDateString("es-CL")}` : ""}
                      </em>
                    </span>
                    <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                      {CLP(Number(d.monto_total) || 0)}
                      {d.documento_emitido_url && <button className="aq-link" onClick={() => verDocumentoEmitido(d.documento_emitido_url)}>Ver PDF</button>}
                      {d.numero_documento_emitido
                        ? <button className="aq-link" onClick={() => deshacerDocumentoEmitido(d.numero_guia)}>Deshacer</button>
                        : <button className="aq-link" onClick={() => deshacerFacturaNoRequerida(d.numero_guia)}>Deshacer</button>}
                    </span>
                  </div>
                ))}
              </>
            )}
          </section>
          );
        })()}

        {credsListas && vista === "carga" && (rol === "admin" || rol === "operador") && (
          <section className="aq-card">
            <div className="aq-modal-head" style={{ marginBottom: 8 }}>
              <div>
                <h2 style={{ margin: 0 }}>Carga de rutas</h2>
                <span className="aq-muted">Pedidos vigentes desde hoy, por fecha de entrega y chofer · totales de lo que falta entregar.</span>
              </div>
              <button className="aq-btn-sec" onClick={cargarCargaRutas} disabled={cargandoCR}>↻ Actualizar</button>
            </div>
            {errorCR && <div className="aq-error" style={{ marginBottom: 8 }}>{errorCR}</div>}
            {cargandoCR && !cargaRutas && <p className="aq-muted">Cargando rutas…</p>}
            {cargaRutas && cargaRutas.pedidos.length === 0 && (
              <p className="aq-muted">No hay pedidos con entrega desde hoy en adelante.</p>
            )}
            {cargaRutas && cargaRutas.pedidos.length > 0 && (() => {
              const itemsPorPed = {};
              cargaRutas.items.forEach((it) => { (itemsPorPed[it.pedido_id] = itemsPorPed[it.pedido_id] || []).push(it); });
              const entPorGuia = {};
              cargaRutas.entregas.forEach((e) => { entPorGuia[e.guide] = e; });
              const fmtFecha = (iso) => {
                const t = new Date(iso + "T12:00:00");
                const txt = t.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
                return txt.charAt(0).toUpperCase() + txt.slice(1);
              };
              const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
              const manana = new Date(Date.now() + 86400000).toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
              const sumarProd = (tot, its) => its.forEach((it) => {
                const k = it.nombre || it.codigo || "Producto";
                tot[k] = (tot[k] || 0) + (Number(it.cantidad) || 0);
              });
              const sumarCompra = (tot, c) => CAMPOS_PRECIO_PROV.forEach(({ k }) => { tot[k] = (tot[k] || 0) + (c[k] || 0); });
              const ordenProd = (tot) => Object.entries(tot).filter(([, n]) => n > 0)
                .sort((a, b) => (/^recarga/i.test(b[0]) - /^recarga/i.test(a[0])) || b[1] - a[1]);
              const fmtN = (n) => Number(n).toLocaleString("es-CL", { maximumFractionDigits: 2 });

              // fecha → chofer → pedidos
              const fechas = {};
              cargaRutas.pedidos.forEach((p) => {
                const f = new Date(p.fecha_min_entrega).toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
                const ch = (p.creado_por || "").trim() || "Sin chofer asignado";
                fechas[f] = fechas[f] || {};
                (fechas[f][ch] = fechas[f][ch] || []).push(p);
              });

              return Object.keys(fechas).sort().map((f) => {
                const choferes = Object.keys(fechas[f]).sort();
                const totDia = {};
                const compDia = {};
                const bloques = choferes.map((ch) => {
                  const peds = fechas[f][ch];
                  const ventas = [];
                  const compras = [];
                  let gestionados = 0;
                  let retirosPend = 0, vaciosPend = 0;
                  peds.forEach((p) => {
                    const its = itemsPorPed[p.id] || [];
                    const ent = entPorGuia[p.numero_guia];
                    const gest = entregaGestionada(ent);
                    const esCompra = its.length > 0 && its.every(esLineaCompra);
                    const retiroIts = its.filter(esLineaRetiro);
                    if (retiroIts.length && !gest) {
                      retirosPend += 1;
                      vaciosPend += retiroIts.reduce((s, it) => s + (Number(it.cantidad) || 0), 0);
                    }
                    const fila = { p, its: its.filter((it) => !esLineaCompra(it) && !esLineaRetiro(it)), ent, gest };
                    if (esCompra) compras.push(fila); else ventas.push(fila);
                    if (gest) gestionados += 1;
                  });
                  const tot = {};
                  ventas.filter((v) => !v.gest).forEach((v) => sumarProd(tot, v.its));
                  sumarProd(totDia, ventas.filter((v) => !v.gest).flatMap((v) => v.its));
                  const totComp = {};
                  compras.filter((c) => !c.gest).forEach((c) => { const d = compraDePedido(c.p); sumarCompra(totComp, d); sumarCompra(compDia, d); });
                  const rutas = [...new Set(peds.map((p) => p.dt_route_id).filter(Boolean))];
                  const sinRuta = peds.filter((p) => !p.dt_route_id && !p._compraApp).length;
                  return { ch, peds, ventas, compras, gestionados, tot, totComp, rutas, sinRuta, retirosPend, vaciosPend };
                });
                const etiqueta = f === hoy ? "Hoy · " : f === manana ? "Mañana · " : "";
                return (
                  <div key={f} className="aq-carga-dia">
                    <div className="aq-carga-dia-head">
                      <strong>{etiqueta}{fmtFecha(f)}</strong>
                      {choferes.length > 1 && (
                        <span className="aq-carga-chips">
                          {ordenProd(totDia).map(([k, n]) => <span key={k} className="aq-chip-n">{fmtN(n)} {k}</span>)}
                          {CAMPOS_PRECIO_PROV.filter(({ k }) => compDia[k] > 0).map(({ k, label }) => (
                            <span key={k} className="aq-chip-n compra">Compra {compDia[k]} {label}</span>
                          ))}
                        </span>
                      )}
                    </div>
                    {bloques.map((b) => {
                      const clave = "cr-" + f + "-" + b.ch;
                      const abierto = !!grupoAbierto[clave];
                      const prodOrd = ordenProd(b.tot);
                      const pendVentas = b.ventas.filter((v) => !v.gest).length;
                      return (
                        <div key={b.ch} className="aq-carga-chofer">
                          <div className="aq-carga-chofer-head">
                            <span>
                              👤 <strong>{b.ch}</strong>
                              <em className="aq-det-chofer">
                                {pendVentas} entrega(s) por hacer
                                {b.compras.length ? ` · ${b.compras.length} compra(s)` : ""}
                                {b.gestionados ? ` · ${b.gestionados} ya gestionado(s), fuera del total` : ""}
                              </em>
                            </span>
                            {b.rutas.length > 0
                              ? <span className="aq-badge ok" title={"Ruta DT " + b.rutas.join(", ")}>Ruta creada{b.sinRuta ? ` · ${b.sinRuta} fuera de ruta` : ""}</span>
                              : <span className="aq-badge warn" title="La ruta no está enlazada en la app (se arma en DispatchTrack o aún no se crea)">Ruta no enlazada</span>}
                          </div>

                          <div className="aq-carga-totales">
                            {prodOrd.length === 0 && !CAMPOS_PRECIO_PROV.some(({ k }) => b.totComp[k] > 0) && (
                              <span className="aq-muted">Nada pendiente por cargar.</span>
                            )}
                            {b.vaciosPend > 0 && (
                              <div className="aq-carga-tot" title="Logística inversa: no se carga, se retira en ruta" style={{ background: "#e8f6fb", borderColor: "#9fd3e6" }}>
                                <span className="n">{b.vaciosPend}</span><span>♻ Vacíos a retirar ({b.retirosPend} retiro{b.retirosPend > 1 ? "s" : ""})</span>
                              </div>
                            )}
                            {prodOrd.map(([k, n]) => (
                              <div key={k} className="aq-carga-tot"><span className="n">{fmtN(n)}</span><span>{k}</span></div>
                            ))}
                          </div>

                          {b.compras.length > 0 && (
                            <div className="aq-carga-compras">
                              <div className="aq-carga-sub">Compras a proveedor</div>
                              {b.compras.map(({ p, gest }) => {
                                const c = compraDePedido(p);
                                const editando = compraEdit && compraEdit.id === p.id;
                                const cli = clientePorId[p.cliente_id]?.nombre || "";
                                return (
                                  <div key={p.id} className="aq-carga-compra">
                                    <div className="aq-det-line">
                                      <span>
                                        {p.numero_guia} · {c.proveedor || <em className="aq-muted">{cli || "sin proveedor"}</em>}
                                        {gest && <span className="aq-badge ok" style={{ marginLeft: 6 }}>Gestionada</span>}
                                        <em className="aq-det-chofer">
                                          {compraTieneCantidades(c)
                                            ? CAMPOS_PRECIO_PROV.filter(({ k }) => c[k] > 0).map(({ k, label }) => `${c[k]} ${label}`).join(" · ")
                                            : "Sin cantidades registradas"}
                                        </em>
                                      </span>
                                      {p._compraApp && <span className="aq-badge ok">Menú Compras</span>}
                                      {!editando && !p._compraApp && (
                                        <button className="aq-link" onClick={() => setCompraEdit({ id: p.id, guia: p.numero_guia, ...c })}>
                                          {compraTieneCantidades(c) ? "Editar" : "Registrar"}
                                        </button>
                                      )}
                                    </div>
                                    {editando && (
                                      <div className="aq-carga-edit">
                                        <label>Proveedor
                                          <SelectProveedorCompra value={compraEdit.proveedor}
                                            onChange={(v) => setCompraEdit({ ...compraEdit, proveedor: v })} />
                                        </label>
                                        {CAMPOS_PRECIO_PROV.map(({ k, label }) => (
                                          <label key={k}>{label}
                                            <input className="aq-num" type="number" min="0" step="1" value={compraEdit[k]}
                                              onChange={(e) => setCompraEdit({ ...compraEdit, [k]: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
                                          </label>
                                        ))}
                                        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                                          <button className="aq-btn" onClick={guardarCompraEdit} disabled={guardandoCompra}>{guardandoCompra ? "Guardando…" : "Guardar"}</button>
                                          <button className="aq-btn-sec" onClick={() => setCompraEdit(null)} disabled={guardandoCompra}>Cancelar</button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                              {CAMPOS_PRECIO_PROV.some(({ k }) => b.totComp[k] > 0) && (
                                <div className="aq-carga-totales">
                                  {CAMPOS_PRECIO_PROV.filter(({ k }) => b.totComp[k] > 0).map(({ k, label }) => (
                                    <div key={k} className="aq-carga-tot compra"><span className="n">{b.totComp[k]}</span><span>{label} a comprar</span></div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {b.ventas.length > 0 && (
                            <>
                              <button className="aq-link" style={{ marginTop: 6 }} onClick={() => setGrupoAbierto((prev) => ({ ...prev, [clave]: !prev[clave] }))}>
                                {abierto ? "Ocultar detalle" : `Ver detalle (${b.ventas.length} pedido(s))`}
                              </button>
                              {abierto && (
                                <div className="aq-carga-detalle">
                                  {b.ventas.map(({ p, its, ent, gest }) => {
                                    const est = estadoEntregaDT(ent, p);
                                    return (
                                      <div key={p.id} className={"aq-det-line" + (gest ? " aq-carga-gest" : "")}>
                                        <span>
                                          {p.numero_guia} · {clientePorId[p.cliente_id]?.nombre || "Cliente"}
                                          <em className="aq-det-chofer">{its.map((it) => `${fmtN(it.cantidad)} ${it.nombre}`).join(" · ") || "sin productos"}</em>
                                        </span>
                                        <span className={"aq-badge " + est.cls}>{est.label}</span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              });
            })()}
          </section>
        )}

        {credsListas && vista === "bidones" && (rol === "admin" || rol === "operador") && (
          <section className="aq-card">
            <div className="aq-modal-head" style={{ marginBottom: 8 }}>
              <div>
                <h2 style={{ margin: 0 }}>Bidones pendientes de retiro</h2>
                <span className="aq-muted">Agrupado por cliente · lo relevante es la cantidad en su poder, no los días (últimos 6 meses).</span>
              </div>
              <button className="aq-btn-sec" onClick={cargarBidonesPend} disabled={cargandoBid}>↻ Actualizar</button>
            </div>

            {errorBid && <div className="aq-error" style={{ marginBottom: 8 }}>{errorBid}</div>}
            {cargandoBid && <p className="aq-muted">Cargando bidones pendientes…</p>}
            {!cargandoBid && bidonesPend && bidonesPend.length === 0 && (
              <p className="aq-muted">No hay bidones pendientes de retiro en el período.</p>
            )}

            {!cargandoBid && bidonesPend && bidonesPend.length > 0 && (() => {
              const grupos = {};
              bidonesPend.forEach((b) => {
                const cid = b.cliente_id || "sin-cliente";
                if (!grupos[cid]) grupos[cid] = { cliente_id: b.cliente_id, guias: [] };
                grupos[cid].guias.push(b);
              });
              const lista = Object.values(grupos).map((g) => {
                const cli = clientePorId[g.cliente_id];
                const pend = g.guias.filter((b) => !b.bidones_retirados_en);
                const resueltos = g.guias.filter((b) => b.bidones_retirados_en);
                const totalPend = pend.reduce((s, b) => s + b.cantidad, 0);
                const proximoPedido = pend.length > 0 && pend.every((b) => b.bidones_proximo_pedido);
                const maxDias = pend.length ? Math.max(...pend.map((b) => b.dias)) : 0;
                return { cliente_id: g.cliente_id, nombre: cli?.nombre || "Cliente", pend, resueltos, totalPend, proximoPedido, maxDias };
              });
              lista.sort((a, b) => (b.pend.length > 0) - (a.pend.length > 0) || b.totalPend - a.totalPend);
              const conPend = lista.filter((g) => g.pend.length > 0);
              const soloResueltos = lista.filter((g) => !g.pend.length && g.resueltos.length > 0);

              if (!conPend.length && !soloResueltos.length) {
                return <p className="aq-muted">No hay bidones pendientes de retiro en el período.</p>;
              }
              return (
                <>
                  {conPend.map((g) => {
                    const claveG = "bid-" + (g.cliente_id || "sc");
                    const abierto = !!grupoAbierto[claveG];
                    const guiasPend = g.pend.map((b) => b.numero_guia);
                    const clave = guiasPend.join(",");
                    const cls = g.totalPend >= 10 ? "bad" : g.totalPend >= 4 ? "warn" : "ok";
                    return (
                      <div className="aq-fact-grupo" key={g.cliente_id || "sc"}>
                        <div className="aq-det-line aq-prov-cab aq-fact-head" onClick={() => setGrupoAbierto((prev) => ({ ...prev, [claveG]: !prev[claveG] }))}>
                          <span>
                            {g.nombre}
                            <em className="aq-det-chofer">{g.pend.length} pedido(s) con bidones · hasta {g.maxDias} día(s) de antigüedad{g.proximoPedido ? " · retiro agendado" + (g.pend.find((b) => b.bidones_retiro_guia)?.bidones_retiro_guia ? " con " + g.pend.find((b) => b.bidones_retiro_guia).bidones_retiro_guia : "") : ""}</em>
                          </span>
                          <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                            <span className={"aq-badge " + cls}>{g.totalPend} bidón(es)</span>
                            <span className="aq-muted">{abierto ? "▲" : "▼"}</span>
                          </span>
                        </div>

                        {abierto && (
                          <div className="aq-fact-detalle">
                            {g.pend.map((b) => (
                              <div className="aq-det-line aq-prov-fact" key={b.numero_guia}>
                                <span>
                                  Guía {b.numero_guia}
                                  <em className="aq-det-chofer">Chofer {b.chofer} · {b.dias} día(s)</em>
                                </span>
                                <span>{b.cantidad} bidón(es)</span>
                              </div>
                            ))}

                            <label className="aq-check-inline">
                              <input
                                type="checkbox"
                                checked={g.proximoPedido}
                                disabled={guardandoBidonGuia === clave}
                                onChange={(e) => marcarBidonesProximoPedidoGrupo(guiasPend, e.target.checked)}
                              />
                              Se retiran en el próximo pedido que realicen (avisa al tomar el pedido)
                            </label>

                            <div className="aq-fact-acciones">
                              <input
                                type="text"
                                placeholder="Pedido / correlativo del retiro"
                                value={bidonesCorrelativo[g.cliente_id] ?? (g.pend.find((b) => b.bidones_retiro_guia)?.bidones_retiro_guia || "")}
                                onChange={(e) => setBidonesCorrelativo((prev) => ({ ...prev, [g.cliente_id]: e.target.value }))}
                                style={{ width: 190 }}
                              />
                              <button
                                className="aq-btn-sec"
                                disabled={guardandoBidonGuia === clave || !(bidonesCorrelativo[g.cliente_id] ?? (g.pend.find((b) => b.bidones_retiro_guia)?.bidones_retiro_guia || "")).trim()}
                                onClick={() => marcarBidonesRetiradosGrupo(guiasPend, bidonesCorrelativo[g.cliente_id] ?? (g.pend.find((b) => b.bidones_retiro_guia)?.bidones_retiro_guia || ""))}
                              >
                                {guardandoBidonGuia === clave ? "Guardando…" : "Marcar retirado"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {soloResueltos.length > 0 && <strong style={{ display: "block", marginTop: 14 }}>Retirados ({soloResueltos.length})</strong>}
                  {soloResueltos.map((g) => {
                    const claveG = "bid-r-" + (g.cliente_id || "sc");
                    const abierto = !!grupoAbierto[claveG];
                    return (
                      <div className="aq-fact-grupo" key={"r" + (g.cliente_id || "sc")}>
                        <div className="aq-det-line aq-prov-fact aq-fact-head" onClick={() => setGrupoAbierto((prev) => ({ ...prev, [claveG]: !prev[claveG] }))}>
                          <span>{g.nombre}<em className="aq-det-chofer">{g.resueltos.length} retiro(s) registrado(s)</em></span>
                          <span className="aq-muted">{abierto ? "▲" : "▼"}</span>
                        </div>
                        {abierto && (
                          <div className="aq-fact-detalle">
                            {g.resueltos.map((b) => (
                              <div className="aq-det-line aq-prov-fact" key={b.numero_guia}>
                                <span>
                                  Guía {b.numero_guia}
                                  <em className="aq-det-chofer">
                                    {b.cantidad} bidón(es) · Retirado {new Date(b.bidones_retirados_en).toLocaleDateString("es-CL")}{b.bidones_retiro_guia ? " · Con pedido " + b.bidones_retiro_guia : ""}
                                  </em>
                                </span>
                                <button className="aq-link" onClick={() => deshacerBidonRetirado(b.numero_guia)}>Deshacer</button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              );
            })()}
          </section>
        )}

        {/* ===================== COTIZACIONES ===================== */}
        {credsListas && vista === "cotizaciones" && (rol === "admin" || rol === "operador") && (
          <section className="aq-card">
            {!cotizEdit ? (
              <>
                <div className="aq-row-head">
                  <h2>Cotizaciones</h2>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button className={verFichas ? "aq-btn" : "aq-btn-sec"} onClick={() => { const v = !verFichas; setVerFichas(v); if (v) cargarListaFichas(); }}>
                      📄 Fichas técnicas
                    </button>
                    <button className="aq-btn-sec" onClick={nuevaCotizacion}>+ Nueva cotización</button>
                  </div>
                </div>

                {verFichas && (
                  <div style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12, marginBottom: 14, background: "#F8FAFC" }}>
                    <div className="aq-row-head" style={{ marginBottom: 8 }}>
                      <strong>Fichas técnicas guardadas</strong>
                      <button className="aq-btn" onClick={() => abrirFichaBiblioteca(null)}>+ Nueva ficha</button>
                    </div>
                    <p className="aq-muted" style={{ marginTop: 0 }}>
                      Una ficha se usa en la cotización cuando el nombre de la línea es igual al nombre de la ficha o empieza con él
                      (ej. la ficha «Bomba de agua USB» sirve para «Bomba de agua USB — negra»). Las variantes con nombre más largo tienen prioridad.
                    </p>
                    <div className="aq-search" style={{ marginBottom: 8 }}>
                      <input placeholder="Buscar ficha…" value={buscarFicha} onChange={(e) => setBuscarFicha(e.target.value)} />
                    </div>
                    {listaFichas === null ? (
                      <p className="aq-muted">Cargando fichas…</p>
                    ) : (() => {
                      const q = buscarFicha.trim().toLowerCase();
                      const lista = listaFichas.filter((f) => !q || (f.producto_nombre || "").toLowerCase().includes(q));
                      if (!lista.length) return <p className="aq-muted">No hay fichas para esta búsqueda.</p>;
                      const nombres = listaFichas.filter((f) => f.activa).map((f) => f.producto_nombre || "");
                      return (
                        <div className="aq-items">
                          {lista.map((f) => {
                            const nom = f.producto_nombre || "(producto del catálogo)";
                            const esVariante = nombres.some((n) => n && n !== nom && nom.startsWith(n));
                            return (
                              <div className="aq-det-line" key={f.id} style={{ display: "flex", alignItems: "center", gap: 10, opacity: f.activa ? 1 : 0.5 }}>
                                {f.imagen_url
                                  ? <img src={f.imagen_url} alt="" style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }} />
                                  : <div style={{ width: 44, height: 44, borderRadius: 8, background: "#E2E8F0" }} />}
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ fontWeight: 700 }}>{nom}</div>
                                  <div className="aq-muted" style={{ fontSize: 12 }}>
                                    {esVariante ? "Variante" : "Ficha base"}
                                    {f.garantia ? " · Garantía " + f.garantia : ""}
                                    {Array.isArray(f.specs) && f.specs.length ? " · " + f.specs.length + " especificación(es)" : ""}
                                    {!f.activa ? " · Desactivada" : ""}
                                  </div>
                                </div>
                                <button className="aq-btn-sec" onClick={() => abrirFichaBiblioteca(f)}>Editar</button>
                                <button className="aq-link" onClick={() => cambiarActivaFicha(f, !f.activa)}>{f.activa ? "Desactivar" : "Activar"}</button>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                )}
                <div className="aq-search" style={{ marginBottom: 8 }}>
                  <input
                    placeholder="Buscar por folio, cliente o RUT…"
                    value={buscarCotiz}
                    onChange={(e) => setBuscarCotiz(e.target.value)}
                  />
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                  <button className={filtroEstadoCotiz === "todas" ? "aq-btn" : "aq-btn-sec"} onClick={() => setFiltroEstadoCotiz("todas")}>Todas</button>
                  {ESTADOS_COTIZ.map((e) => (
                    <button key={e} className={filtroEstadoCotiz === e ? "aq-btn" : "aq-btn-sec"} onClick={() => setFiltroEstadoCotiz(e)}>
                      {ESTADO_COTIZ_LABEL[e]}
                    </button>
                  ))}
                </div>

                {errorCotiz && <div className="aq-error" style={{ marginBottom: 8 }}>{errorCotiz}</div>}
                {cargandoCotiz && <p className="aq-muted">Cargando cotizaciones…</p>}

                {!cargandoCotiz && (() => {
                  const q = buscarCotiz.trim().toLowerCase();
                  const lista = cotizaciones
                    .filter((c) => filtroEstadoCotiz === "todas" || c.estado === filtroEstadoCotiz)
                    .filter((c) => {
                      if (!q) return true;
                      const cli = c.cliente_id ? clientes.find((x) => x.id === c.cliente_id) : null;
                      const nombre = (cli?.nombre || c.razon_social || "").toLowerCase();
                      const rut = (c.rut_empresa || cli?.rut || "").toLowerCase();
                      return (c.folio || "").toLowerCase().includes(q) || nombre.includes(q) || rut.includes(q);
                    });
                  if (lista.length === 0) return <p className="aq-muted">No hay cotizaciones para este filtro.</p>;
                  return (
                    <div className="aq-items">
                      {lista.map((c) => {
                        const cli = c.cliente_id ? clientes.find((x) => x.id === c.cliente_id) : null;
                        const nombre = cli?.nombre || c.razon_social || "(sin nombre)";
                        return (
                          <div className="aq-det-line" key={c.id} style={{ cursor: "pointer" }} onClick={() => abrirCotizacion(c)}>
                            <span>
                              <strong>{c.folio}</strong> · {nombre}{!c.cliente_id ? " · potencial" : ""}
                              <em className="aq-det-chofer">{c.fecha_emision} · {ESTADO_COTIZ_LABEL[c.estado] || c.estado}</em>
                            </span>
                            <span>{CLP(c.total)}</span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </>
            ) : (
              <>
                <div className="aq-row-head">
                  <h2>{cotizEdit._nuevo ? "Nueva cotización" : "Cotización " + cotizEdit.folio}</h2>
                  <button className="aq-link" onClick={() => { setCotizEdit(null); setOkCotiz(""); }}>Volver</button>
                </div>

                {okCotiz && <div className={"aq-result " + (okCotiz.startsWith("Error") ? "bad" : "ok")}>{okCotiz}</div>}
                {!cotizEdit._nuevo && (
                  <p className="aq-muted">Estado actual: <strong>{ESTADO_COTIZ_LABEL[cotizEdit.estado] || cotizEdit.estado}</strong></p>
                )}

                <div className="aq-row-head" style={{ marginTop: 4 }}>
                  <strong className="aq-mini">Cliente</strong>
                  {cotizEdit.estado !== "procesada" && (
                    <span style={{ display: "flex", gap: 8 }}>
                      <button className={cotizClienteTipo === "existente" ? "aq-btn" : "aq-btn-sec"} onClick={() => setCotizClienteTipo("existente")}>Cliente existente</button>
                      <button className={cotizClienteTipo === "potencial" ? "aq-btn" : "aq-btn-sec"} onClick={() => setCotizClienteTipo("potencial")}>Potencial (solo RUT empresa)</button>
                    </span>
                  )}
                </div>

                {cotizClienteTipo === "existente" ? (
                  <div className="aq-search" style={{ marginBottom: 8 }}>
                    {cotizEdit.cliente_id ? (
                      <p>
                        <strong>{cotizEdit.cliente_nombre}</strong>{" "}
                        {cotizEdit.estado !== "procesada" && (
                          <button className="aq-link" onClick={() => setCotizEdit((prev) => ({ ...prev, cliente_id: null, cliente_nombre: "" }))}>cambiar</button>
                        )}
                      </p>
                    ) : (
                      <>
                        <input
                          placeholder="Buscar por nombre, RUT o código…"
                          value={buscarCotizCliente}
                          onChange={(e) => setBuscarCotizCliente(e.target.value)}
                          autoFocus
                        />
                        {resultadosCotizCliente.length > 0 && (
                          <ul className="aq-results">
                            {resultadosCotizCliente.map((c) => (
                              <li key={c.id} onClick={() => elegirClienteCotiz(c)}>
                                <strong>{c.nombre}</strong>
                                <span>{c.rut || c.codigo_cliente}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <div className="aq-grid-2">
                    <label>RUT empresa
                      <input
                        value={cotizEdit.rut_empresa || ""}
                        disabled={cotizEdit.estado === "procesada"}
                        onChange={(e) => setCotizEdit((prev) => ({ ...prev, rut_empresa: e.target.value }))}
                        placeholder="76.123.456-7"
                      />
                    </label>
                    <label>Razón social
                      <input
                        value={cotizEdit.razon_social || ""}
                        disabled={cotizEdit.estado === "procesada"}
                        onChange={(e) => setCotizEdit((prev) => ({ ...prev, razon_social: e.target.value }))}
                      />
                    </label>
                    <label>Contacto (nombre)
                      <input
                        value={cotizEdit.contacto_nombre || ""}
                        disabled={cotizEdit.estado === "procesada"}
                        onChange={(e) => setCotizEdit((prev) => ({ ...prev, contacto_nombre: e.target.value }))}
                      />
                    </label>
                    <label>Contacto (email)
                      <input
                        type="email"
                        value={cotizEdit.contacto_email || ""}
                        disabled={cotizEdit.estado === "procesada"}
                        onChange={(e) => setCotizEdit((prev) => ({ ...prev, contacto_email: e.target.value }))}
                      />
                    </label>
                    <label>Contacto (teléfono)
                      <input
                        value={cotizEdit.contacto_telefono || ""}
                        disabled={cotizEdit.estado === "procesada"}
                        onChange={(e) => setCotizEdit((prev) => ({ ...prev, contacto_telefono: e.target.value }))}
                      />
                    </label>
                  </div>
                )}

                <div className="aq-grid-2" style={{ marginTop: 12 }}>
                  <label>Fecha emisión
                    <input type="date" value={cotizEdit.fecha_emision || ""} onChange={(e) => setCotizEdit((prev) => ({ ...prev, fecha_emision: e.target.value }))} />
                  </label>
                  <label>Válida hasta
                    <input type="date" value={cotizEdit.fecha_vigencia || ""} onChange={(e) => setCotizEdit((prev) => ({ ...prev, fecha_vigencia: e.target.value }))} />
                  </label>
                </div>

                <div className="aq-row-head" style={{ marginTop: 16 }}>
                  <h2>Productos</h2>
                  <button className="aq-btn-sec" onClick={agregarLineaCotiz}>+ Agregar línea</button>
                </div>
                {itemsCotiz.length === 0 ? (
                  <p className="aq-muted">Agrega los productos a cotizar.</p>
                ) : (
                  <div className="aq-items">
                    {itemsCotiz.map((it) => (
                      <div key={it.key}>
                        <div className="aq-item">
                          <select value={it.producto_id || ""} onChange={(e) => cambiarProductoCotizLinea(it.key, e.target.value)}>
                            {it.producto_id === "eq-custom" && <option value="eq-custom">{it.nombre}</option>}
                            {Object.entries(catalogoCotizPorGrupo).map(([grupo, lista]) => (
                              <optgroup key={grupo} label={grupo}>
                                {lista.map((p) => (
                                  <option key={p.id} value={p.id}>{p.codigo} · {p.nombre}</option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                          <input
                            className="aq-num"
                            type="number"
                            min="0"
                            step="1"
                            value={it.cantidad}
                            onChange={(e) => cambiarCantidadCotizLinea(it.key, Number(e.target.value))}
                            aria-label="Cantidad"
                          />
                          <input
                            className="aq-num"
                            type="number"
                            min="0"
                            value={it.precio_unit}
                            onChange={(e) => cambiarPrecioCotizLinea(it.key, Number(e.target.value))}
                            aria-label="Precio unitario"
                          />
                          <span className="aq-sub">{CLP(Math.round((it.cantidad || 0) * (it.precio_unit || 0)))}</span>
                          <button className="aq-x" onClick={() => quitarLineaCotiz(it.key)} aria-label="Quitar">×</button>
                        </div>
                        <div className="aq-item-ficha">
                          <label className="aq-check">
                            <input
                              type="checkbox"
                              checked={!!it.incluir_ficha}
                              onChange={(e) => toggleFichaCotizLinea(it.key, e.target.checked)}
                            />
                            Incluir ficha técnica en el PDF
                          </label>
                          {it.incluir_ficha && (
                            <button type="button" className="aq-link" onClick={() => abrirEditorFicha(it)}>
                              {fichasProducto[keyFicha(it)] ? "Editar ficha" : "Crear ficha"}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <p style={{ textAlign: "right", marginTop: 8 }}><strong>Total: {CLP(totalCotiz)}</strong> <span className="aq-muted">(IVA incluido)</span></p>

                {condicionCotiz && (
                  <div style={{ marginTop: 8, border: "1px solid " + (cotizEdit.incluir_condicion ? "#0D9488" : "#CBD5E1"), background: cotizEdit.incluir_condicion ? "#F0FDFA" : "#F8FAFC", borderRadius: 10, padding: "10px 12px" }}>
                    <label className="aq-check" style={{ fontWeight: 700, fontSize: 13, color: cotizEdit.incluir_condicion ? "#0D9488" : "#475569" }}>
                      <input
                        type="checkbox"
                        checked={!!cotizEdit.incluir_condicion}
                        onChange={(e) => setCotizEdit((prev) => ({ ...prev, incluir_condicion: e.target.checked }))}
                      />{" "}
                      Incluir condición especial del cliente: {condicionCotiz.titulo}
                    </label>
                    <div style={{ fontSize: 12, color: "#3F4E63", marginTop: 4, opacity: cotizEdit.incluir_condicion ? 1 : 0.6 }}>{condicionCotiz.texto}</div>
                    <div style={{ fontSize: 11, color: "#64748B", marginTop: 6 }}>Solo se agrega al PDF y al correo si marcas la casilla.</div>
                  </div>
                )}

                <label className="aq-full" style={{ marginTop: 8 }}>Notas / condiciones
                  <textarea rows="3" value={cotizEdit.notas || ""} onChange={(e) => setCotizEdit((prev) => ({ ...prev, notas: e.target.value }))} placeholder="Ej: precios no incluyen IVA · válido para despacho en RM · forma de pago…" />
                </label>

                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
                  <button className="aq-btn" onClick={guardarCotizacion} disabled={guardandoCotiz}>
                    {guardandoCotiz ? "Guardando…" : "Guardar cotización"}
                  </button>
                  {!cotizEdit._nuevo && (
                    <button className="aq-btn-sec" disabled={generandoPdfCotiz} onClick={() => descargarPdfCotizacion(cotizEdit, itemsCotiz)}>
                      {generandoPdfCotiz ? "Generando PDF…" : "Descargar PDF"}
                    </button>
                  )}
                  {cotizEdit.estado !== "procesada" && (
                    <button className="aq-btn" style={{ background: "#0D9488" }} disabled={enviandoCotiz || guardandoCotiz} onClick={enviarCotizacionCorreo}>
                      {enviandoCotiz ? "Enviando…" : cotizEdit.enviada_at ? "Reenviar por correo" : "Emitir y enviar"}
                    </button>
                  )}
                  {!cotizEdit._nuevo && (
                    <button className="aq-btn-sec" onClick={copiarTextoEnvioCotiz}>Copiar texto de envío</button>
                  )}
                  {!cotizEdit._nuevo && (
                    <button className="aq-btn-sec" onClick={duplicarCotizacion}>Duplicar para otra sucursal</button>
                  )}
                  {!cotizEdit._nuevo && cotizEdit.estado !== "procesada" && (
                    <>
                      <select value={cotizEdit.estado} onChange={(e) => cambiarEstadoCotiz(cotizEdit, e.target.value)}>
                        {ESTADOS_COTIZ.filter((e) => e !== "procesada").map((e) => (
                          <option key={e} value={e}>{ESTADO_COTIZ_LABEL[e]}</option>
                        ))}
                      </select>
                      <button className="aq-btn-sec" disabled={procesandoCotiz} onClick={() => procesarCotizacion(cotizEdit)}>
                        {procesandoCotiz ? "Procesando…" : "Procesar cotización"}
                      </button>
                    </>
                  )}
                </div>
                {cotizEdit.enviada_at && (
                  <p className="aq-muted" style={{ marginTop: 8 }}>
                    ✉️ Enviada por correo el {new Date(cotizEdit.enviada_at).toLocaleString("es-CL", { timeZone: "America/Santiago", dateStyle: "short", timeStyle: "short" })}
                    {Array.isArray(cotizEdit.enviada_a) && cotizEdit.enviada_a.length ? " a " + cotizEdit.enviada_a.join(", ") : ""}
                    {Number(cotizEdit.envios_count) > 1 ? " · " + cotizEdit.envios_count + " envíos" : ""}
                  </p>
                )}
                {cotizClienteTipo === "potencial" && cotizEdit.estado !== "procesada" && (
                  <p className="aq-muted" style={{ marginTop: 8 }}>
                    Este cliente aún no existe en la ficha de Clientes: se crea automáticamente al presionar "Procesar cotización".
                  </p>
                )}
              </>
            )}
          </section>
        )}

        {/* Modal: crear/editar ficha técnica de producto (se anexa opcionalmente al PDF de cotización) */}
        {fichaEditKey && fichaEditDraft && (
          <div className="aq-modal-ov" onClick={() => !guardandoFicha && cerrarEditorFicha()}>
            <div className="aq-modal" onClick={(e) => e.stopPropagation()}>
              <div className="aq-modal-head">
                <div>
                  <strong>Ficha técnica</strong>
                  <span className="aq-muted">{fichaEditDraft.producto_nombre || "Producto"}</span>
                </div>
                <button className="aq-link" disabled={guardandoFicha} onClick={cerrarEditorFicha}>Cerrar ✕</button>
              </div>

              {okFicha && <div className={"aq-result " + (okFicha.startsWith("Error") ? "bad" : "ok")}>{okFicha}</div>}

              <div className="aq-modal-edit">
                {String(fichaEditKey).startsWith("lib:") && !fichaEditDraft.producto_id && (
                  <label className="aq-full">Nombre del producto (tal como aparece en la cotización)
                    <input
                      value={fichaEditDraft.producto_nombre || ""}
                      onChange={(e) => setFichaEditDraft((prev) => ({ ...prev, producto_nombre: e.target.value }))}
                      placeholder="Ej: Bomba de agua USB"
                    />
                  </label>
                )}
                <label className="aq-full">Descripción
                  <textarea
                    rows="2"
                    value={fichaEditDraft.descripcion || ""}
                    onChange={(e) => setFichaEditDraft((prev) => ({ ...prev, descripcion: e.target.value }))}
                    placeholder="Descripción breve del producto/equipo"
                  />
                </label>
                <div className="aq-grid-2">
                  <label>Imagen
                    <input type="file" accept="image/*" onChange={elegirImagenFichaLocal} />
                  </label>
                  <label>Garantía
                    <input
                      value={fichaEditDraft.garantia || ""}
                      onChange={(e) => setFichaEditDraft((prev) => ({ ...prev, garantia: e.target.value }))}
                      placeholder="Ej: 12 meses"
                    />
                  </label>
                </div>
                {fichaEditDraft.imagen_url && (
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
                    <img src={fichaEditDraft.imagen_url} alt="Vista previa" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }} />
                    <button type="button" className="aq-link" onClick={quitarImagenFicha}>Quitar imagen</button>
                  </div>
                )}
              </div>

              <div className="aq-modal-edit">
                <div className="aq-row-head">
                  <strong>Especificaciones</strong>
                  <button className="aq-btn-sec" type="button" onClick={agregarSpecFicha}>+ Agregar</button>
                </div>
                {(fichaEditDraft.specs || []).length === 0 ? (
                  <p className="aq-muted">Sin especificaciones aún (ej: Capacidad, Dimensiones, Voltaje…).</p>
                ) : (
                  fichaEditDraft.specs.map((s, i) => (
                    <div className="aq-items-edit-row" key={i}>
                      <input
                        style={{ flex: 1 }}
                        value={s.label}
                        onChange={(e) => cambiarSpecFicha(i, "label", e.target.value)}
                        placeholder="Ej: Capacidad"
                      />
                      <input
                        style={{ flex: 1 }}
                        value={s.value}
                        onChange={(e) => cambiarSpecFicha(i, "value", e.target.value)}
                        placeholder="Ej: 20 litros"
                      />
                      <button className="aq-x" type="button" onClick={() => quitarSpecFicha(i)} aria-label="Quitar">×</button>
                    </div>
                  ))
                )}
              </div>

              <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
                <button className="aq-btn" onClick={guardarFicha} disabled={guardandoFicha}>
                  {guardandoFicha ? "Guardando…" : "Guardar ficha"}
                </button>
                <button className="aq-btn-sec" disabled={guardandoFicha} onClick={cerrarEditorFicha}>Cancelar</button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: marcar pagado con respaldo bancario */}
        {pagoModal && (
          <div className="aq-modal-ov" onClick={() => !subiendoPago && setPagoModal(null)}>
            <div className="aq-modal" onClick={(e) => e.stopPropagation()}>
              <div className="aq-modal-head">
                <div>
                  <strong>Registrar pago</strong>
                  <span className="aq-muted">{pagoModal.proveedor} · Guía {pagoModal.numero_guia} · {CLP(pagoModal.monto)}</span>
                </div>
                <button className="aq-link" disabled={subiendoPago} onClick={() => setPagoModal(null)}>Cerrar ✕</button>
              </div>
              <div className="aq-modal-edit">
                <label className="aq-mini">Respaldo bancario (foto del comprobante)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => { setPagoFoto(e.target.files?.[0] || null); setErrorPago(""); }}
                />
                {pagoFoto && <p className="aq-mini">Archivo: {pagoFoto.name}</p>}
                {errorPago && <div className="aq-error" style={{ marginTop: 8 }}>{errorPago}</div>}
                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                  <button className="aq-btn" style={{ marginTop: 0 }} disabled={subiendoPago || !pagoFoto} onClick={confirmarPago}>
                    {subiendoPago ? "Registrando…" : "Confirmar pago"}
                  </button>
                  <button className="aq-btn-sec" disabled={subiendoPago} onClick={() => setPagoModal(null)}>Cancelar</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal: pago de Fine o uso de crédito Fine en una compra a Aguafine */}
        {fineModal && (
          <div className="aq-modal-ov" onClick={() => !guardandoFine && setFineModal(null)}>
            <div className="aq-modal" onClick={(e) => e.stopPropagation()}>
              <div className="aq-modal-head">
                <div>
                  <strong>{fineModal.tipo === "pago" ? "Registrar pago de Fine" : "Pagar con crédito Fine"}</strong>
                  <span className="aq-muted">{fineModal.titulo}</span>
                </div>
                <button className="aq-link" disabled={guardandoFine} onClick={() => setFineModal(null)}>Cerrar ✕</button>
              </div>
              <div className="aq-modal-edit">
                <div className="aq-desglose" style={{ marginBottom: 10 }}>
                  {fineModal.tipo === "credito" && (
                    <div className="aq-desglose-row"><span>Saldo de la compra</span><strong>{CLP(fineModal.compra.saldo ?? fineModal.compra.monto)}</strong></div>
                  )}
                  <div className="aq-desglose-row total"><span>Máximo a registrar</span><strong>{CLP(fineModal.maximo)}</strong></div>
                </div>
                <label className="aq-mini">Monto (CLP) · puede ser parcial</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max={fineModal.maximo}
                  value={fineMonto}
                  onChange={(e) => { setFineMonto(e.target.value); setErrorFine(""); }}
                  placeholder={`Máx. ${fineModal.maximo}`}
                />
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button className="aq-link" type="button" onClick={() => setFineMonto(String(fineModal.maximo))}>Usar el máximo</button>
                </div>
                <label className="aq-mini" style={{ marginTop: 10, display: "block" }}>Nota (opcional)</label>
                <input type="text" value={fineNota} onChange={(e) => setFineNota(e.target.value)} placeholder={fineModal.tipo === "pago" ? "Ej: transferencia 24/10" : "Ej: compensación recarga"} />
                {errorFine && <div className="aq-error" style={{ marginTop: 8 }}>{errorFine}</div>}
                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                  <button className="aq-btn" style={{ marginTop: 0 }} disabled={guardandoFine} onClick={confirmarFine}>
                    {guardandoFine ? "Registrando…" : "Confirmar"}
                  </button>
                  <button className="aq-btn-sec" disabled={guardandoFine} onClick={() => setFineModal(null)}>Cancelar</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal: registrar abono parcial (cobro cliente o deuda proveedor) */}
        {abonoModal && (
          <div className="aq-modal-ov" onClick={() => !guardandoAbono && setAbonoModal(null)}>
            <div className="aq-modal" onClick={(e) => e.stopPropagation()}>
              <div className="aq-modal-head">
                <div>
                  <strong>Registrar abono</strong>
                  <span className="aq-muted">
                    {abonoModal.titulo || abonoModal.numero_guia} · Guía {abonoModal.numero_guia}
                  </span>
                </div>
                <button className="aq-link" disabled={guardandoAbono} onClick={() => setAbonoModal(null)}>Cerrar ✕</button>
              </div>
              <div className="aq-modal-edit">
                <div className="aq-desglose" style={{ marginBottom: 10 }}>
                  <div className="aq-desglose-row"><span>Monto total</span><strong>{CLP(abonoModal.tipo === "cobro" ? abonoModal.monto_total : abonoModal.monto)}</strong></div>
                  <div className="aq-desglose-row"><span>Abonado</span><strong className="pos">{CLP(abonoModal.tipo === "cobro" ? abonoModal.cobro_abonado : abonoModal.abonado)}</strong></div>
                  <div className="aq-desglose-row total"><span>Saldo pendiente</span><strong className="neg">{CLP(abonoModal.saldo)}</strong></div>
                </div>
                <label className="aq-mini">Monto del abono (CLP)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max={abonoModal.saldo}
                  value={abonoMonto}
                  onChange={(e) => { setAbonoMonto(e.target.value); setErrorAbono(""); }}
                  placeholder={`Máx. ${abonoModal.saldo}`}
                />
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button className="aq-link" type="button" onClick={() => setAbonoMonto(String(abonoModal.saldo))}>Abonar saldo completo</button>
                </div>
                {abonoModal.tipo === "cobro" && (
                  <>
                    <label className="aq-mini" style={{ marginTop: 10, display: "block" }}>Fecha real del pago</label>
                    <input type="date" value={abonoFecha} max={hoyCL()} onChange={(e) => { setAbonoFecha(e.target.value); setErrorAbono(""); }} />
                    <span className="aq-mini aq-muted" style={{ display: "block", marginTop: 4 }}>
                      El día en que el cliente pagó (según la transferencia o el comprobante), no el día en que se registra. Con esta fecha se calcula la mora.
                    </span>
                  </>
                )}
                {errorAbono && <div className="aq-error" style={{ marginTop: 8 }}>{errorAbono}</div>}

                {abonoHist.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <strong className="aq-mini">Historial de abonos</strong>
                    {abonoHist.map((h) => (
                      <div className="aq-det-line" key={h.id}>
                        <span className="aq-tr-sub">
                          {h.fecha_pago
                            ? "Pagó el " + fechaCLTexto(h.fecha_pago)
                            : h.fecha ? new Date(h.fecha).toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "2-digit" }) : ""}
                          {h.registrado_por ? " · " + h.registrado_por : ""}
                        </span>
                        <span>{CLP(h.monto)}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                  <button className="aq-btn" style={{ marginTop: 0 }} disabled={guardandoAbono || !(Number(abonoMonto) > 0)} onClick={confirmarAbono}>
                    {guardandoAbono ? "Registrando…" : "Confirmar abono"}
                  </button>
                  <button className="aq-btn-sec" disabled={guardandoAbono} onClick={() => setAbonoModal(null)}>Cancelar</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================== CONFIRMACIÓN ===================== */}
        {credsListas && vista === "confirmacion" && confirma && (
          <section className="aq-card aq-confirm">
            <div className="aq-confirm-head">
              <span className="aq-check-ico" aria-hidden>✓</span>
              <h2>Pedido {confirma.guia} ingresado</h2>
            </div>
            <pre className="aq-confirm-msg">{confirma.mensaje}</pre>
            {confirma.planTexto && <p className="aq-plan-ok">{confirma.planTexto}</p>}
            <div className={"aq-email-line " + (confirma.emailEnviado ? "ok" : confirma.emailDestino ? "warn" : "muted")}>
              {confirma.pedidoInterno
                ? "Pedido interno (compra, Fine o monto $0): no se envía correo al cliente."
                : confirma.emailEnviado
                ? `Confirmación enviada automáticamente por correo a ${confirma.emailDestino}.`
                : "El cliente no tiene un correo válido registrado: no se envió confirmación por correo."}
            </div>
            {confirma.sync !== "enviado_dt" && (
              <p className="aq-muted">Envío a DispatchTrack pendiente; el pedido quedó guardado.</p>
            )}
            {confirma.sync === "enviado_dt" && (
              <>
                <a
                  className="aq-btn"
                  style={{ display: "inline-block", textAlign: "center", textDecoration: "none", marginTop: 8 }}
                  href="https://aquatrisq.dispatchtrack.com/widget/y5BFZ8SR5zDTonHzOuStvQ"
                  target="_blank"
                  rel="noreferrer"
                >
                  Seguir mi pedido
                </a>
                <p className="aq-muted" style={{ marginTop: 4 }}>
                  Ingresa el N° {confirma.guia} en el buscador de la página que se abre.
                </p>
              </>
            )}
            <div className="aq-confirm-acts">
              <button className="aq-btn" onClick={() => { setConfirma(null); setVista(esOrbital ? "hub" : "inicio"); }}>Volver al inicio</button>
              <button className="aq-btn-sec" onClick={() => { setConfirma(null); setVista("nuevo"); }}>Otro pedido</button>
            </div>
          </section>
        )}

        {/* ===================== MANTENEDORES (Bloque 4) ===================== */}
        {credsListas && !cargando && !errorCarga && vista === "mantenedor" && (
          <>
            {/* Sub-pestañas */}
            <div className="aq-subtabs">
              <button className={mantTab === "clientes" ? "on" : ""} onClick={() => { setMantTab("clientes"); setCliEdit(null); setOkCli(""); }}>Clientes</button>
              {rol === "admin" && (
                <button className={mantTab === "productos" ? "on" : ""} onClick={() => { setMantTab("productos"); setProdEdit(null); setOkProd(""); }}>Productos</button>
              )}
              {rol === "admin" && (
                <button className={mantTab === "perfiles" ? "on" : ""} onClick={() => { setMantTab("perfiles"); setPerfEdit(null); setOkPerf(""); }}>Perfiles</button>
              )}
            </div>

            {/* ---------- CLIENTES (operador agrega/edita · admin full) ---------- */}
            {mantTab === "clientes" && (
              <section className="aq-card">
                {!cliEdit ? (
                  <>
                    <div className="aq-row-head">
                      <h2>Clientes</h2>
                      <button className="aq-btn-sec" onClick={nuevoCliente}>+ Nuevo cliente</button>
                    </div>
                    <div className="aq-search">
                      <input
                        placeholder="Buscar por nombre, RUT, código o domicilio (0004-1)"
                        value={buscarMant}
                        onChange={(e) => setBuscarMant(e.target.value)}
                        autoFocus
                      />
                      {resultadosMant.length > 0 && (
                        <ul className="aq-results">
                          {resultadosMant.map((r) => (
                            <li
                              key={r.cliente.id + "|" + (r.dom?.id || "")}
                              onClick={() => { editarCliente(r.cliente); setBuscarMant(""); }}
                              className={r.cliente.bloqueado ? "aq-li-alerta" : ""}
                            >
                              <strong>{r.cliente.lista_negra ? "⛔ " : r.cliente.bloqueado ? "⚠ " : ""}{r.cliente.nombre}{r.cliente.activo === false ? " · inactivo" : ""}</strong>
                              <span>
                                {r.dom?.identificador_dt
                                  ? r.dom.identificador_dt + " · " + (r.dom.etiqueta || r.dom.direccion || "")
                                  : (r.cliente.codigo_cliente || r.cliente.rut || "")}
                                {r.cliente.lista_negra ? " · lista negra" : r.cliente.bloqueado ? " · bloqueado" : ""}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    {okCli && <div className={"aq-result " + (okCli.startsWith("Error") ? "bad" : "ok")}>{okCli}</div>}
                    <p className="aq-muted">
                      Busca un cliente para editarlo o crea uno nuevo.
                      {rol === "operador" ? " Como operador puedes crear y editar; la baja la realiza un administrador." : ""}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="aq-row-head">
                      <h2>{cliEdit._nuevo ? "Nuevo cliente" : "Editar cliente"}</h2>
                      <button className="aq-link" onClick={() => { setCliEdit(null); setOkCli(""); }}>Volver</button>
                    </div>
                    {!cliEdit._nuevo && semaforoCli && (
                      <div className={"aq-semaforo " + semaforoCli.cls}>
                        <span className="aq-sem-dot" />
                        Comportamiento de pago: {semaforoCli.label}
                      </div>
                    )}
                    {!cliEdit._nuevo && semaforoCli && semaforoCli.moroso && (
                      <p className="aq-mini" style={{ color: "#b42318", fontWeight: 600, margin: "-6px 0 10px" }}>
                        Cliente moroso: exigir pago anticipado en próximos pedidos.
                      </p>
                    )}
                    {!cliEdit._nuevo && (() => {
                      const doms = todosDomicilios.filter((d) => d.cliente_id === cliEdit.id);
                      return (
                        <div className="aq-contactos">
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                            <strong>Domicilios ({doms.length})</strong>
                            {!domEdit && (
                              <button className="aq-link" onClick={() => { setDomEdit({ _nuevo: true, cliente_id: cliEdit.id, identificador_dt: "", etiqueta: "", direccion: "", comuna: "", es_principal: false }); setOkDom(""); setErrDom(""); }}>
                                + Agregar domicilio
                              </button>
                            )}
                          </div>

                          {/* Editor de domicilio */}
                          {domEdit && (
                            <div className="aq-dom-edit">
                              <strong style={{ display: "block", marginBottom: 8, color: "var(--navy)" }}>{domEdit._nuevo ? "Nuevo domicilio" : "Editar domicilio"}</strong>
                              <div className="aq-grid" style={{ gap: 8 }}>
                                <label>
                                  Identificador (NNNN-N) *
                                  <input value={domEdit.identificador_dt || ""} readOnly={!domEdit._nuevo} onChange={(e) => setDomEdit({ ...domEdit, identificador_dt: e.target.value })} placeholder="Ej: 0215-2" />
                                  {domEdit._nuevo && <span className="aq-mini">Debe ser único (ej: 0215-2, 0215-3…)</span>}
                                </label>
                                <label>
                                  Nombre contacto
                                  <input value={domEdit.etiqueta || ""} onChange={(e) => setDomEdit({ ...domEdit, etiqueta: e.target.value })} placeholder="Ej: Juan Pérez / Dpto 5" />
                                </label>
                                <label className="aq-full">
                                  Dirección *
                                  <input value={domEdit.direccion || ""} onChange={(e) => setDomEdit({ ...domEdit, direccion: e.target.value })} placeholder="Ej: Av. Providencia 1234, Dpto 5" />
                                </label>
                                <label>
                                  Comuna
                                  <select value={domEdit.comuna || ""} onChange={(e) => setDomEdit({ ...domEdit, comuna: e.target.value })}>
                                    <option value="">— Selecciona comuna —</option>
                                    {domEdit.comuna && !COMUNAS_RM.includes(domEdit.comuna) && (
                                      <option value={domEdit.comuna}>{domEdit.comuna} (actual)</option>
                                    )}
                                    {COMUNAS_RM.map((c) => <option key={c} value={c}>{c}</option>)}
                                  </select>
                                </label>
                              </div>
                              <label className="aq-check" style={{ marginTop: 10 }}>
                                <input type="checkbox" checked={!!domEdit.es_principal} onChange={(e) => setDomEdit({ ...domEdit, es_principal: e.target.checked })} />
                                Domicilio principal
                              </label>
                              {errDom && <div className="aq-result bad" style={{ marginTop: 8 }}>{errDom}</div>}
                              {okDom && <div className="aq-result ok" style={{ marginTop: 8 }}>{okDom}</div>}
                              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                                <button className="aq-btn" style={{ flex: 1 }} disabled={guardandoDom} onClick={guardarDomicilio}>
                                  {guardandoDom ? "Guardando…" : (domEdit._nuevo ? "Agregar" : "Guardar cambios")}
                                </button>
                                <button className="aq-btn-sec" onClick={() => { setDomEdit(null); setErrDom(""); setOkDom(""); }}>Cancelar</button>
                              </div>
                            </div>
                          )}

                          {/* Lista de domicilios */}
                          {!domEdit && (
                            <ul>
                              {doms.length === 0 && <li><span className="aq-muted">Sin domicilios registrados.</span></li>}
                              {doms.map((d) => (
                                <li key={d.id} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                                  <div>
                                    <span className="aq-cont-nom">{d.etiqueta || "(sin nombre)"}{d.es_principal ? " · principal" : ""}</span>
                                    <span className="aq-cont-sub">{d.identificador_dt}{d.direccion ? " · " + d.direccion : ""}{d.comuna ? ", " + d.comuna : ""}</span>
                                  </div>
                                  <button className="aq-link" style={{ whiteSpace: "nowrap", fontSize: 12, marginTop: 2 }} onClick={() => { setDomEdit({ ...d, _nuevo: false }); setOkDom(""); setErrDom(""); }}>
                                    Editar
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}

                          {okDom && !domEdit && <div className="aq-result ok" style={{ marginTop: 8 }}>{okDom}</div>}
                          {doms.length > 0 && !domEdit && <span className="aq-mini" style={{ marginTop: 6, display: "block" }}>En Nuevo pedido puedes elegir a qué domicilio va el despacho.</span>}
                        </div>
                      );
                    })()}
                    <div className="aq-grid">
                      <label>Nombre<input value={cliEdit.nombre || ""} readOnly={rol !== "admin"} onChange={(e) => rol === "admin" && setCliEdit({ ...cliEdit, nombre: e.target.value })} /></label>
                      <label>RUT<input value={cliEdit.rut || ""} readOnly={rol !== "admin"} onChange={(e) => rol === "admin" && setCliEdit({ ...cliEdit, rut: e.target.value })} placeholder="12.345.678-9" /></label>
                      <label>Código cliente
                        <input value={cliEdit.codigo_cliente || ""} disabled readOnly title="Código correlativo, no editable" />
                        <span className="aq-mini">{cliEdit._nuevo ? "Se genera automático (formato 2212-1)" : "Correlativo, no editable"}</span>
                      </label>
                      <label>Teléfono<input value={cliEdit.telefono || ""} readOnly={rol !== "admin"} onChange={(e) => rol === "admin" && setCliEdit({ ...cliEdit, telefono: e.target.value })} /></label>
                      <label>Email<input type="email" value={cliEdit.email || ""} readOnly={rol !== "admin"} onChange={(e) => rol === "admin" && setCliEdit({ ...cliEdit, email: e.target.value })} placeholder="correo@cliente.cl" /></label>
                      <label>Marca
                        <select value={cliEdit.marca || ""} disabled={rol !== "admin"} onChange={(e) => rol === "admin" && setCliEdit({ ...cliEdit, marca: e.target.value })}>
                          <option value="">—</option>
                          {MARCAS.map((m) => <option key={m} value={m}>{m}</option>)}
                        </select>
                      </label>
                    </div>
                    <label className="aq-check" style={{ marginTop: 14 }}>
                      <input type="checkbox" checked={!!cliEdit.es_empresa} disabled={rol !== "admin"} onChange={(e) => rol === "admin" && setCliEdit({ ...cliEdit, es_empresa: e.target.checked })} />
                      Es empresa (factura)
                    </label>
                    {cliEdit.es_empresa && (
                      <div className="aq-grid" style={{ marginTop: 10 }}>
                        <label>Razón social<input value={cliEdit.razon_social || ""} readOnly={rol !== "admin"} onChange={(e) => rol === "admin" && setCliEdit({ ...cliEdit, razon_social: e.target.value })} /></label>
                        <label>Giro<input value={cliEdit.giro || ""} readOnly={rol !== "admin"} onChange={(e) => rol === "admin" && setCliEdit({ ...cliEdit, giro: e.target.value })} /></label>
                      </div>
                    )}
                    <label className="aq-full">Notas<textarea rows="2" readOnly={rol !== "admin"} value={cliEdit.notas || ""} onChange={(e) => rol === "admin" && setCliEdit({ ...cliEdit, notas: e.target.value })} /></label>
                    <label className="aq-check" style={{ marginTop: 12 }}>
                      <input type="checkbox" checked={!!cliEdit.pago_anticipado} disabled={rol !== "admin"} onChange={(e) => rol === "admin" && setCliEdit({ ...cliEdit, pago_anticipado: e.target.checked })} />
                      Solo con pago anticipado (no se aceptan pagos posteriores)
                    </label>
                    {cliEdit.pago_anticipado && (
                      <label className="aq-full">Motivo
                        <textarea rows="2" value={cliEdit.pago_anticipado_motivo || ""} readOnly={rol !== "admin"} onChange={(e) => rol === "admin" && setCliEdit({ ...cliEdit, pago_anticipado_motivo: e.target.value })} placeholder="Ej: Cambio de política, pagaba con atraso" />
                      </label>
                    )}
                    <label className="aq-check" style={{ marginTop: 12 }}>
                      <input type="checkbox" checked={!!cliEdit.bloqueado} onChange={(e) => setCliEdit({ ...cliEdit, bloqueado: e.target.checked })} />
                      Cliente bloqueado para comprar
                    </label>
                    {cliEdit.bloqueado && (
                      <label className="aq-full">Motivo del bloqueo
                        <textarea rows="2" value={cliEdit.motivo_bloqueo || ""} readOnly={rol !== "admin"} onChange={(e) => rol === "admin" && setCliEdit({ ...cliEdit, motivo_bloqueo: e.target.value })} placeholder="Ej: Bloqueo por no pago" />
                      </label>
                    )}
                    {rol !== "admin" && !cliEdit._nuevo && (
                      <p className="aq-mini" style={{ color: "var(--muted)", marginTop: 8 }}>Solo el administrador puede editar los datos del cliente.</p>
                    )}
                    <div className="aq-mant-acts">
                      {rol === "admin" && (
                        <button className="aq-btn" disabled={guardandoCli} onClick={guardarCliente}>
                          {guardandoCli ? "Guardando…" : (cliEdit._nuevo ? "Crear cliente" : "Guardar cambios")}
                        </button>
                      )}
                      {!cliEdit._nuevo && (
                        <button className="aq-btn-sec" disabled={cargandoHist} onClick={() => verHistorial(cliEdit)}>
                          {cargandoHist ? "Cargando…" : "Ver pedidos"}
                        </button>
                      )}
                      {rol === "admin" && !cliEdit._nuevo && cliEdit.activo !== false && (
                        <button className="aq-btn-danger" onClick={() => desactivarCliente(cliEdit)}>Desactivar</button>
                      )}
                      {rol === "admin" && !cliEdit._nuevo && cliEdit.activo === false && (
                        <button className="aq-btn-sec" onClick={() => reactivarCliente(cliEdit)}>Activar</button>
                      )}
                    </div>
                    {okCli && <div className={"aq-result " + (okCli.startsWith("Error") ? "bad" : "ok")}>{okCli}</div>}

                    {/* Plan prepago del cliente: consumo, factura (ver / descargar / enviar) y pedidos del plan */}
                    {!cliEdit._nuevo && <PlanClienteFicha key={cliEdit.id} clienteId={cliEdit.id} clienteEmail={cliEdit.email} rol={rol} />}

                    {/* Historial de pedidos del cliente */}
                    {errorHist && <div className="aq-result bad" style={{ marginTop: 12 }}>{errorHist}</div>}
                    {histPedidos !== null && (
                      <div className="aq-hist">
                        <div className="aq-hist-head">
                          <h3>Historial de pedidos {histPedidos.length ? `(${histPedidos.length})` : ""}</h3>
                          <button className="aq-link" onClick={() => { setHistPedidos(null); setHistAbierto(null); }}>Ocultar</button>
                        </div>
                        {histPedidos.length === 0 ? (
                          <p className="aq-muted">Este cliente no tiene pedidos registrados.</p>
                        ) : (
                          <div className="aq-tabla">
                            {histPedidos.map((p) => {
                              const entrega = p.numero_guia ? histEntregas[p.numero_guia] : null;
                              const ent = estadoEntregaDT(entrega, p);
                              const dom = domPorId[p.domicilio_id];
                              const abierto = histAbierto === p.id;
                              const its = histItems[p.id] || [];
                              const answers = answersFromRaw(entrega);
                              return (
                                <div key={p.id} className="aq-hist-ped">
                                  <div className="aq-hist-row" onClick={() => toggleHistItems(p.id)}>
                                    <div className="aq-hist-main">
                                      <strong>{p.numero_guia || "—"}</strong>
                                      <span className="aq-tr-sub">
                                        {(p.created_at ? new Date(p.created_at).toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "2-digit" }) : "")}
                                        {dom?.comuna ? " · " + dom.comuna : ""}
                                        {p.tipo_pago ? " · " + p.tipo_pago : ""}
                                      </span>
                                    </div>
                                    <span className="aq-tr-monto">{CLP(p.monto_total)}{p.por_cobrar && <em className="aq-pc">PC</em>}</span>
                                    <span className={"aq-badge " + ent.cls}>{ent.label}</span>
                                    <span className="aq-hist-caret">{abierto ? "▾" : "▸"}</span>
                                  </div>
                                  {abierto && (
                                    <div className="aq-hist-det">
                                      {its.length === 0 ? (
                                        <p className="aq-muted">Cargando detalle…</p>
                                      ) : (
                                        <ul className="aq-hist-items">
                                          {its.map((l) => (
                                            <li key={l.id}>
                                              <span>{l.cantidad} × {l.nombre}{l.codigo ? " (" + l.codigo + ")" : ""}</span>
                                              <span>{CLP((Number(l.cantidad) || 0) * (Number(l.precio_unit) || 0))}</span>
                                            </li>
                                          ))}
                                        </ul>
                                      )}
                                      {/* Retorno de DispatchTrack (entrega del chofer) */}
                                      {entrega && (
                                        <div className="aq-hist-pod">
                                          <strong>Entrega (DispatchTrack)</strong>
                                          {entrega.gestionado_en && <div>Gestionado: {new Date(entrega.gestionado_en).toLocaleString("es-CL")}</div>}
                                          {entrega.contact_name && <div>Recibe / domicilio: {entrega.contact_name}</div>}
                                          {entrega.substatus && <div>Resultado: {entrega.substatus}</div>}
                                          {(entrega.bidon_pendiente !== null && entrega.bidon_pendiente !== undefined) && <div>Bidón pendiente: {entrega.bidon_pendiente}</div>}
                                          {entrega.chofer && <div>Chofer: {entrega.chofer}</div>}
                                          {entrega.ruta && <div>Ruta: {entrega.ruta}</div>}
                                          {(entrega.latitude && entrega.longitude) && (
                                            <div><a className="aq-link" href={`https://maps.google.com/?q=${entrega.latitude},${entrega.longitude}`} target="_blank" rel="noreferrer">Ver ubicación de entrega</a></div>
                                          )}
                                          {answers.length > 0 && (
                                            <div className="aq-hist-form">
                                              {answers.map((a, idx) => (
                                                <div key={idx}><em>{a.name}:</em> {/^https?:\/\//.test(a.val) ? <a className="aq-link" href={a.val} target="_blank" rel="noreferrer">ver archivo</a> : a.val}</div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      )}
                                      {(p.cobro_cobrado || p.cobro_recuperado || (Number(p.cobro_intentos) || 0) > 0 || esPagoNo(entrega)) && (
                                        <div className="aq-hist-pago">
                                          <strong>Cobro</strong>
                                          {p.cobro_cobrado ? (
                                            <div>✓ Pagado{p.cobro_fecha_pago ? " el " + fechaCLTexto(p.cobro_fecha_pago) : p.cobro_at ? " (registrado el " + new Date(p.cobro_at).toLocaleDateString("es-CL") + ")" : ""}{p.cobro_por ? " · " + p.cobro_por : ""} · {CLP(p.monto_total)}</div>
                                          ) : esPagoNo(entrega) ? (
                                            (Number(p.cobro_abonado) || 0) > 0
                                              ? <div>Abonado {CLP(p.cobro_abonado)} · Saldo {CLP(Math.max(0, (Number(p.monto_total) || 0) - (Number(p.cobro_abonado) || 0)))}</div>
                                              : <div>Pendiente de cobro · {CLP(p.monto_total)}</div>
                                          ) : null}
                                          {p.cobro_recuperado && <div>✓ Bidón recuperado</div>}
                                          {(Number(p.cobro_intentos) || 0) > 0 && <div>Intentos de cobro: {p.cobro_intentos}</div>}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}

            {/* ---------- PRODUCTOS (admin · pausar SKU) ---------- */}
            {mantTab === "productos" && rol === "admin" && (
              <section className="aq-card">
                {!prodEdit ? (
                  <>
                    <div className="aq-row-head">
                      <h2>Productos</h2>
                      <button className="aq-btn-sec" onClick={nuevoProducto}>+ Nuevo producto</button>
                    </div>
                    <input
                      className="aq-buscar-ped"
                      placeholder="Buscar por nombre o código (SKU)"
                      value={buscarProd}
                      onChange={(e) => setBuscarProd(e.target.value)}
                    />
                    {errorProd && <div className="aq-result bad">{errorProd}</div>}
                    {okProd && <div className={"aq-result " + (okProd.startsWith("Error") ? "bad" : "ok")}>{okProd}</div>}
                    {cargandoProd ? (
                      <p className="aq-muted">Cargando productos…</p>
                    ) : (
                      <div className="aq-list">
                        {productosAll
                          .filter((p) => {
                            const q = buscarProd.trim().toLowerCase();
                            return !q || (p.nombre || "").toLowerCase().includes(q) || (p.codigo || "").toLowerCase().includes(q);
                          })
                          .map((p) => (
                            <div className={"aq-list-row" + (p.activo ? "" : " off")} key={p.id}>
                              <div className="aq-list-main">
                                <strong>{p.nombre}</strong>
                                <span>{p.codigo}{p.familia ? " · " + p.familia : ""} · {CLP(p.precio_lista)}{p.precio_variable ? " · variable" : ""}</span>
                              </div>
                              <span className={"aq-badge " + (p.activo ? "ok" : "warn")}>{p.activo ? "Activo" : "Pausado"}</span>
                              <button className="aq-btn-sec" onClick={() => togglePausaProducto(p)}>{p.activo ? "Pausar" : "Activar"}</button>
                              <button className="aq-btn-sec" onClick={() => editarProducto(p)}>Editar</button>
                            </div>
                          ))}
                        {productosAll.length === 0 && <p className="aq-muted">Sin productos.</p>}
                      </div>
                    )}
                    <p className="aq-muted">Pausar un SKU lo deja fuera de “Nuevo pedido” sin borrarlo. Reactívalo cuando vuelva a haber stock.</p>
                  </>
                ) : (
                  <>
                    <div className="aq-row-head">
                      <h2>{prodEdit._nuevo ? "Nuevo producto" : "Editar producto"}</h2>
                      <button className="aq-link" onClick={() => { setProdEdit(null); setOkProd(""); }}>Volver</button>
                    </div>
                    <div className="aq-grid">
                      <label>Código (SKU)<input value={prodEdit.codigo || ""} onChange={(e) => setProdEdit({ ...prodEdit, codigo: e.target.value })} /></label>
                      <label>Nombre<input value={prodEdit.nombre || ""} onChange={(e) => setProdEdit({ ...prodEdit, nombre: e.target.value })} /></label>
                      <label>Familia<input value={prodEdit.familia || ""} onChange={(e) => setProdEdit({ ...prodEdit, familia: e.target.value })} /></label>
                      <label>Precio lista<input type="number" min="0" value={prodEdit.precio_lista ?? 0} onChange={(e) => setProdEdit({ ...prodEdit, precio_lista: Number(e.target.value) })} /></label>
                    </div>
                    <label className="aq-full">Descripción<textarea rows="2" value={prodEdit.descripcion || ""} onChange={(e) => setProdEdit({ ...prodEdit, descripcion: e.target.value })} /></label>
                    <div className="aq-checks">
                      <label className="aq-check"><input type="checkbox" checked={!!prodEdit.activo} onChange={(e) => setProdEdit({ ...prodEdit, activo: e.target.checked })} /> Activo (aparece en Nuevo pedido)</label>
                      <label className="aq-check"><input type="checkbox" checked={!!prodEdit.precio_variable} onChange={(e) => setProdEdit({ ...prodEdit, precio_variable: e.target.checked })} /> Precio variable</label>
                      <label className="aq-check"><input type="checkbox" checked={!!prodEdit.requiere_factura} onChange={(e) => setProdEdit({ ...prodEdit, requiere_factura: e.target.checked })} /> Requiere factura</label>
                    </div>
                    <div className="aq-grid" style={{ marginTop: 10 }}>
                      <label>Descuento por volumen
                        <select value={prodEdit.modo_descuento_volumen || "ninguno"} onChange={(e) => setProdEdit({ ...prodEdit, modo_descuento_volumen: e.target.value })}>
                          <option value="ninguno">Ninguno</option>
                          <option value="porcentaje">Porcentaje</option>
                          <option value="tramos">Tramos (se gestionan aparte)</option>
                        </select>
                      </label>
                      {prodEdit.modo_descuento_volumen === "porcentaje" && (
                        <>
                          <label>Umbral (cant.)<input type="number" min="0" value={prodEdit.desc_volumen_umbral ?? ""} onChange={(e) => setProdEdit({ ...prodEdit, desc_volumen_umbral: e.target.value })} /></label>
                          <label>% descuento<input type="number" min="0" max="100" value={prodEdit.desc_volumen_pct ?? ""} onChange={(e) => setProdEdit({ ...prodEdit, desc_volumen_pct: e.target.value })} /></label>
                        </>
                      )}
                    </div>
                    {prodEdit.modo_descuento_volumen === "tramos" && (
                      <p className="aq-muted">Los tramos de precio se cargan en la tabla <code>precio_tramos</code> (no editable en este mantenedor todavía).</p>
                    )}
                    <button className="aq-btn" disabled={guardandoProd} onClick={guardarProducto}>
                      {guardandoProd ? "Guardando…" : (prodEdit._nuevo ? "Crear producto" : "Guardar cambios")}
                    </button>
                    {okProd && <div className={"aq-result " + (okProd.startsWith("Error") ? "bad" : "ok")}>{okProd}</div>}
                  </>
                )}
              </section>
            )}

            {/* ---------- PERFILES (admin) ---------- */}
            {mantTab === "perfiles" && rol === "admin" && (
              <section className="aq-card">
                {!perfEdit ? (
                  <>
                    <div className="aq-row-head"><h2>Perfiles de acceso</h2></div>
                    {errorPerf && <div className="aq-result bad">{errorPerf}</div>}
                    {okPerf && <div className={"aq-result " + (okPerf.startsWith("Error") ? "bad" : "ok")}>{okPerf}</div>}
                    {cargandoPerf ? (
                      <p className="aq-muted">Cargando perfiles…</p>
                    ) : (
                      <div className="aq-list">
                        {perfiles.map((p) => (
                          <div className={"aq-list-row" + (p.activo ? "" : " off")} key={p.id}>
                            <div className="aq-list-main">
                              <strong>{p.nombre || "(sin nombre)"}{session && p.id === session.user.id ? " · tú" : ""}</strong>
                              <span>rol: {p.rol}{p.activo ? "" : " · inactivo"}</span>
                            </div>
                            <span className={"aq-badge " + (p.activo ? "ok" : "warn")}>{p.activo ? "Activo" : "Inactivo"}</span>
                            <button className="aq-btn-sec" onClick={() => editarPerfil(p)}>Editar</button>
                          </div>
                        ))}
                        {perfiles.length === 0 && (
                          <p className="aq-muted">No se ven perfiles. Si esperabas ver más, falta la política RLS de lectura de admin en <code>perfiles</code> (te dejo el SQL en el chat).</p>
                        )}
                      </div>
                    )}
                    <p className="aq-muted">
                      Para <strong>crear</strong> un acceso nuevo: primero crea el usuario en Supabase (Authentication → Add user) y luego asígnale rol aquí. La creación de logins no se hace desde la app por seguridad.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="aq-row-head">
                      <h2>Editar perfil</h2>
                      <button className="aq-link" onClick={() => { setPerfEdit(null); setOkPerf(""); }}>Volver</button>
                    </div>
                    <div className="aq-grid">
                      <label>Nombre<input value={perfEdit.nombre || ""} onChange={(e) => setPerfEdit({ ...perfEdit, nombre: e.target.value })} /></label>
                      <label>Rol
                        <select value={perfEdit.rol} onChange={(e) => setPerfEdit({ ...perfEdit, rol: e.target.value })}>
                          <option value="admin">admin</option>
                          <option value="operador">operador</option>
                          <option value="gerencial">gerencial</option>
                        </select>
                      </label>
                    </div>
                    <label className="aq-check" style={{ marginTop: 12 }}>
                      <input type="checkbox" checked={!!perfEdit.activo} onChange={(e) => setPerfEdit({ ...perfEdit, activo: e.target.checked })} />
                      Perfil activo
                    </label>
                    {session && perfEdit.id === session.user.id && (
                      <p className="aq-muted">Es tu propio usuario: no puedes quitarte el rol admin ni desactivarte.</p>
                    )}
                    <button className="aq-btn" disabled={guardandoPerf} onClick={guardarPerfil}>
                      {guardandoPerf ? "Guardando…" : "Guardar cambios"}
                    </button>
                    {okPerf && <div className={"aq-result " + (okPerf.startsWith("Error") ? "bad" : "ok")}>{okPerf}</div>}
                  </>
                )}
              </section>
            )}
          </>
        )}

        {/* ===================== COBRANZAS (gestión de cobro) ===================== */}
        {credsListas && vista === "cobranzas" && rol !== "gerencial" && (
          <section className="aq-card">
            <div className="aq-row-head">
              <h2>Gestión de cobro</h2>
              <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <button className="aq-btn-sec" onClick={cargarCobranzas} disabled={cargandoCob}>↻ Actualizar</button>
                <button className="aq-link" onClick={() => setVista("inicio")}>Volver</button>
              </span>
            </div>
            <p className="aq-muted">Pedidos entregados con <strong>Pago = No</strong> en el formulario del chofer. Márcalos como <strong>Pagado</strong> indicando la fecha real, el medio de pago, la cuenta donde entró el dinero y, si lo tienes, el comprobante. Cada pago queda en el registro de movimientos (no se borra: si se corrige, queda anulado).</p>
            <div className="aq-export-cob">
              <span>Movimientos de cobro del mes</span>
              <input type="month" value={mesExportCob} onChange={(e) => setMesExportCob(e.target.value)} />
              <button className="aq-btn-sec" disabled={exportandoCob || !mesExportCob} onClick={() => exportarMovimientosCobro(mesExportCob)}>
                {exportandoCob ? "Generando…" : "⬇ Exportar Excel"}
              </button>
            </div>

            <div className="aq-subtabs" style={{ marginTop: 4 }}>
              <button className={filtroCob === "pendientes" ? "on" : ""} onClick={() => setFiltroCob("pendientes")}>Pendientes</button>
              <button className={filtroCob === "gestionados" ? "on" : ""} onClick={() => setFiltroCob("gestionados")}>Cobrados</button>
              <button className={filtroCob === "vencidos" ? "on" : ""} onClick={() => setFiltroCob("vencidos")}>+30 días</button>
              <button className={filtroCob === "todos" ? "on" : ""} onClick={() => setFiltroCob("todos")}>Todos</button>
              <button className={filtroCob === "listanegra" ? "on" : ""} onClick={() => setFiltroCob("listanegra")}>⛔ Lista negra</button>
            </div>
            {filtroCob === "listanegra" && (
              <p className="aq-muted" style={{ marginTop: 6 }}>Clientes con deuda declarada incobrable por decisión gerencial. Quedan bloqueados, no se atienden y su deuda no cuenta en la estadística de cobranza.</p>
            )}

            <input
              className="aq-buscar-ped"
              style={{ marginTop: 8 }}
              placeholder="Buscar por cliente, RUT, guía o comuna…"
              value={buscarCob}
              onChange={(e) => setBuscarCob(e.target.value)}
            />

            {errorCob && <div className="aq-result bad" style={{ marginTop: 10 }}>{errorCob}</div>}
            {okCob && <div className="aq-result ok" style={{ marginTop: 10 }}>{okCob}</div>}

            {!cargandoCob && (cobranzas || []).length > 0 && (
              <div className="aq-cob-resumen">
                <div className="aq-cob-rcard">
                  <span>Deuda generada</span>
                  <strong>{CLP(cobResumen.generada)}</strong>
                  <em>{cobResumen.total} pedido(s) impagos</em>
                </div>
                <div className="aq-cob-rcard ok">
                  <span>Recuperado (cobrado)</span>
                  <strong>{CLP(cobResumen.cobrado)}</strong>
                  <em>{cobResumen.recCount} con bidón recuperado</em>
                </div>
                <div className="aq-cob-rcard pend">
                  <span>Pendiente</span>
                  <strong>{CLP(cobResumen.pend)}</strong>
                  <em>{cobResumen.pendCount} pedido(s)</em>
                </div>
                <div className={"aq-cob-rcard" + (cobResumen.venc > 0 ? " venc" : "")}>
                  <span>Deuda +30 días</span>
                  <strong>{CLP(cobResumen.venc)}</strong>
                  <em>{cobResumen.vencCount} pedido(s) vencidos</em>
                </div>
              </div>
            )}
            {!cargandoCob && cobResumen.incobCount > 0 && (
              <p className="aq-muted" style={{ marginTop: 6 }}>
                Fuera de la estadística: {CLP(cobResumen.incob)} declarados incobrables ({cobResumen.incobCount} pedido(s)) · <button className="aq-link" onClick={() => setFiltroCob("listanegra")}>ver lista negra</button>
              </p>
            )}

            {cargandoCob ? (
              <p className="aq-muted" style={{ marginTop: 12 }}>Cargando…</p>
            ) : (cobranzas || []).length === 0 && filtroCob !== "listanegra" ? (
              <p className="aq-muted" style={{ marginTop: 12 }}>No hay entregas con Pago = No.</p>
            ) : cobGrupos.length === 0 ? (
              <p className="aq-muted" style={{ marginTop: 12 }}>{filtroCob === "listanegra" ? "No hay clientes en la lista negra." : "Nada en este filtro."}</p>
            ) : (
              <div className="aq-tabla" style={{ marginTop: 6 }}>
                {cobGrupos.map((g) => {
                  const cli = clientePorId[g.clienteId];
                  const abierto = !!cobExpand[g.clienteId];
                  const vencido = g.diasMax > 30 && filtroCob !== "listanegra";
                  const enLN = !!cli?.lista_negra;
                  const procIncob = guardandoCob === "incob-" + g.clienteId;
                  return (
                    <div className="aq-cob-grupo" key={g.clienteId}>
                      <div className="aq-cob-grow" onClick={() => setCobExpand((prev) => ({ ...prev, [g.clienteId]: !prev[g.clienteId] }))}>
                        <div className="aq-cob-main">
                          <strong>{cli?.nombre || "Cliente"}{enLN ? " · ⛔ lista negra" : cli?.bloqueado ? " · ⚠ bloqueado" : ""}</strong>
                          <span className="aq-tr-sub">
                            {filtroCob === "listanegra"
                              ? (g.count + " pedido(s) incobrable(s)" + (cli?.lista_negra_at ? " · desde " + new Date(cli.lista_negra_at).toLocaleDateString("es-CL") : "") + (cli?.lista_negra_por ? " · " + cli.lista_negra_por : ""))
                              : (g.count + " pedido(s) impago(s)")}
                            {g.diasMax > 0 && filtroCob !== "listanegra" ? " · más antiguo " + g.diasMax + " días" : ""}
                          </span>
                        </div>
                        <span className="aq-tr-monto">{CLP(g.deuda)}</span>
                        {vencido && <span className="aq-badge bad">+30 días</span>}
                        <span className="aq-hist-caret">{abierto ? "▾" : "▸"}</span>
                      </div>
                      {abierto && rol === "admin" && (
                        <div className="aq-fact-acciones" style={{ margin: "6px 0 8px" }}>
                          {enLN ? (
                            <>
                              {cli?.lista_negra_motivo && <span className="aq-muted">Motivo: {cli.lista_negra_motivo}</span>}
                              <button className="aq-link" disabled={procIncob} onClick={() => quitarListaNegra(g.clienteId, g.orders)}>
                                {procIncob ? "Guardando…" : "Sacar de la lista negra"}
                              </button>
                            </>
                          ) : g.deuda > 0 && incobPanel !== g.clienteId ? (
                            <button className="aq-btn-sec aq-btn-incob" onClick={() => { setIncobPanel(g.clienteId); setIncobMotivo(""); }}>
                              ⛔ Declarar incobrable · lista negra
                            </button>
                          ) : incobPanel === g.clienteId ? (
                            <>
                              <span className="aq-muted">Se declarará incobrable la deuda pendiente ({CLP(g.deuda)}), el cliente queda bloqueado en la lista negra y no se atiende.</span>
                              <input placeholder="Motivo (opcional)" value={incobMotivo} onChange={(e) => setIncobMotivo(e.target.value)} />
                              <button className="aq-btn-sec aq-btn-incob" disabled={procIncob} onClick={() => declararIncobrable(g.clienteId, g.orders, incobMotivo)}>
                                {procIncob ? "Guardando…" : "Confirmar incobrable"}
                              </button>
                              <button className="aq-link" onClick={() => setIncobPanel(null)}>Cancelar</button>
                            </>
                          ) : null}
                        </div>
                      )}
                      {abierto && filtroCob !== "listanegra" && !enLN && (() => {
                        const impagos = g.orders.filter(({ pedido: p }) => !p.es_plan && !p.cobro_cobrado && !p.cobro_incobrable);
                        if (impagos.length < 2) return null;
                        const pg = pagoGrupal && pagoGrupal.clienteId === g.clienteId ? pagoGrupal : null;
                        const procG = guardandoCob === "grupo-" + g.clienteId;
                        if (!pg) {
                          return (
                            <div className="aq-fact-acciones" style={{ margin: "6px 0 8px" }}>
                              <button className="aq-btn-sec" onClick={() => abrirPagoGrupal(g)}>💳 Registrar un solo pago por varios pedidos</button>
                              <span className="aq-mini aq-muted">Cuando una transferencia paga varios pedidos (p. ej. una sola factura).</span>
                            </div>
                          );
                        }
                        const selPeds = impagos.filter(({ pedido: p }) => pg.sel[p.id]).map((o) => o.pedido);
                        const totalSel = selPeds.reduce((s, p) => s + (Number(p.monto_total) || 0), 0);
                        const setPg = (patch) => setPagoGrupal((prev) => ({ ...prev, ...patch }));
                        return (
                          <div className="aq-pago-grupal">
                            <strong>Pago consolidado · un solo pago</strong>
                            <div className="aq-pago-grupal-lista">
                              {impagos.map(({ pedido: p }) => (
                                <label key={p.id} className="aq-pago-grupal-item">
                                  <input type="checkbox" checked={!!pg.sel[p.id]} onChange={(ev) => setPg({ sel: { ...pg.sel, [p.id]: ev.target.checked } })} />
                                  <span>{p.numero_guia || "—"}</span>
                                  <span className="aq-tr-monto">{CLP(Number(p.monto_total) || 0)}</span>
                                </label>
                              ))}
                            </div>
                            <div className="aq-pago-grupal-total">
                              <span>{selPeds.length} pedido(s) seleccionados</span>
                              <strong>Total del pago: {CLP(totalSel)}</strong>
                            </div>
                            <div className="aq-fact-acciones" style={{ marginTop: 8 }}>
                              <label className="aq-fecha-pago">
                                <span>Fecha real del pago</span>
                                <input type="date" value={pg.fecha} max={hoyCL()} onChange={(ev) => setPg({ fecha: ev.target.value })} />
                              </label>
                              <label className="aq-fecha-pago">
                                <span>Medio</span>
                                <select value={pg.medio} onChange={(ev) => { const c = cuentaPorMedio(ev.target.value); setPg({ medio: ev.target.value, ...(c ? { cuenta: c } : {}) }); }}>
                                  {MEDIOS_PAGO.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
                                </select>
                              </label>
                              <label className="aq-fecha-pago">
                                <span>Entró a</span>
                                <select value={pg.cuenta} onChange={(ev) => setPg({ cuenta: ev.target.value })}>
                                  <option value="">— Cuenta —</option>
                                  {cuentasDinero.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                                </select>
                              </label>
                              <label className="aq-fecha-pago">
                                <span>N° factura</span>
                                <input placeholder="Opcional" value={pg.docNumero} onChange={(ev) => setPg({ docNumero: ev.target.value })} style={{ width: 90 }} />
                              </label>
                              <span className="aq-mini aq-muted">Comprobante:</span>
                              <input type="file" accept="image/*,application/pdf" title="Comprobante de la transferencia (recomendado)" onChange={(ev) => setPg({ archivo: ev.target.files?.[0] || null })} />
                            </div>
                            <div className="aq-fact-acciones" style={{ marginTop: 8 }}>
                              <button className="aq-btn-sec on" disabled={procG || selPeds.length < 2 || !pg.fecha || !pg.medio || !pg.cuenta} onClick={() => confirmarPagoGrupal(g)}>
                                {procG ? "Guardando…" : `Confirmar pago de ${CLP(totalSel)}`}
                              </button>
                              <button className="aq-link" onClick={() => setPagoGrupal(null)}>Cancelar</button>
                            </div>
                          </div>
                        );
                      })()}
                      {abierto && (
                        <div className="aq-cob-orders">
                          {g.orders.map(({ pedido: p, entrega: e }) => {
                            const dom = domPorId[p.domicilio_id];
                            const intentos = Number(p.cobro_intentos) || 0;
                            const enProceso = guardandoCob === p.id;
                            const dias = e?.gestionado_en ? Math.floor((Date.now() - new Date(e.gestionado_en).getTime()) / 86400000) : null;
                            const montoP = Number(p.monto_total) || montoEntrega(e) || 0;
                            const abonadoP = Number(p.cobro_abonado) || 0;
                            const saldoP = p.cobro_cobrado ? 0 : Math.max(0, montoP - abonadoP);
                            return (
                              <div className="aq-cob" key={p.id}>
                                <div className="aq-cob-head">
                                  <div className="aq-cob-main">
                                    <strong>{p.numero_guia || "—"}</strong>
                                    <span className="aq-tr-sub">
                                      {(dom?.comuna || e?.contact_name) ? (dom?.comuna || e?.contact_name) : ""}
                                      {e?.gestionado_en ? " · " + new Date(e.gestionado_en).toLocaleDateString("es-CL", { day: "2-digit", month: "short" }) : ""}
                                      {dias != null ? " · " + dias + " días" : ""}
                                    </span>
                                  </div>
                                  <div style={{ textAlign: "right" }}>
                                    <span className="aq-tr-monto">{CLP(montoP)}</span>
                                    {abonadoP > 0 && !p.cobro_cobrado && (
                                      <div className="aq-tr-sub">Abonado {CLP(abonadoP)} · Saldo {CLP(saldoP)}</div>
                                    )}
                                  </div>
                                </div>
                                <div className="aq-cob-badges">
                                  {p.cobro_incobrable
                                    ? <span className="aq-badge bad">Incobrable{p.incobrable_at ? " · " + new Date(p.incobrable_at).toLocaleDateString("es-CL") : ""}</span>
                                    : <span className={"aq-badge " + (p.cobro_cobrado ? "ok" : "warn")}>{p.cobro_cobrado ? "Pagado" : "No pagado"}</span>}
                                  {p.cobro_cobrado && !p.cobro_incobrable && !p.cobro_respaldo_path && <span className="aq-badge warn">Sin comprobante</span>}
                                  {p.es_plan && <span className="aq-badge" title="Factura del plan prepago; los pedidos del plan no se cobran aparte">Plan prepago</span>}
                                  {p.cobro_cobrado && p.cobro_pago_grupo_id && <span className="aq-badge" title="Pagado junto con otros pedidos en una sola transferencia">Pago consolidado</span>}
                                  {abonadoP > 0 && !p.cobro_cobrado && <span className="aq-badge">Abonado {CLP(abonadoP)} · Saldo {CLP(saldoP)}</span>}
                                </div>
                                {cobroRespaldoPedido === p.id && (
                                  <div className="aq-fact-acciones" style={{ marginTop: 8 }}>
                                    <label className="aq-fecha-pago">
                                      <span>Fecha real del pago</span>
                                      <input type="date" value={cobroFechaPago} max={hoyCL()} onChange={(e) => setCobroFechaPago(e.target.value)} />
                                    </label>
                                    <label className="aq-fecha-pago">
                                      <span>Medio</span>
                                      <select value={cobroMedio} onChange={(e) => { setCobroMedio(e.target.value); const c = cuentaPorMedio(e.target.value); if (c) setCobroCuenta(c); }}>
                                        {MEDIOS_PAGO.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
                                      </select>
                                    </label>
                                    <label className="aq-fecha-pago">
                                      <span>Entró a</span>
                                      <select value={cobroCuenta} onChange={(e) => setCobroCuenta(e.target.value)}>
                                        <option value="">— Cuenta —</option>
                                        {cuentasDinero.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                                      </select>
                                    </label>
                                    <span className="aq-mini aq-muted">Comprobante:</span>
                                    <input
                                      type="file"
                                      accept="image/*,application/pdf"
                                      title="Comprobante de pago (recomendado)"
                                      onChange={(e) => setCobroRespaldoArchivo(e.target.files?.[0] || null)}
                                    />
                                    <button className="aq-btn-sec" disabled={enProceso || !cobroFechaPago || !cobroMedio || !cobroCuenta} onClick={() => marcarCobradoConRespaldo(p, cobroRespaldoArchivo, cobroFechaPago, cobroMedio, cobroCuenta)}>
                                      {enProceso ? "Guardando…" : "Confirmar pago"}
                                    </button>
                                    <button className="aq-link" onClick={() => { setCobroRespaldoPedido(null); setCobroRespaldoArchivo(null); }}>Cancelar</button>
                                  </div>
                                )}
                                {p.cobro_incobrable ? (
                                <div className="aq-cob-acts">
                                  <button className="aq-link" onClick={() => abrirPedidoModal(p)}>Ver detalle</button>
                                </div>
                                ) : (
                                <div className="aq-cob-acts">
                                  <button className={"aq-btn-sec" + (p.cobro_cobrado ? " on" : "")} disabled={enProceso} onClick={() => marcarCobroCampo(p, "cobro_cobrado")}>
                                    {p.cobro_cobrado ? "✓ Pagado" : "Marcar pagado"}
                                  </button>
                                  {p.cobro_cobrado && p.cobro_respaldo_path && (
                                    <button className="aq-link" onClick={() => verRespaldoCobro(p.cobro_respaldo_path)}>Ver comprobante</button>
                                  )}
                                  {p.cobro_cobrado && !p.cobro_respaldo_path && (
                                    adjuntoPedido === p.id ? (
                                      <span className="aq-fecha-pago">
                                        <input type="file" accept="image/*,application/pdf" onChange={(ev) => setAdjuntoArchivo(ev.target.files?.[0] || null)} />
                                        <button className="aq-btn-sec" disabled={enProceso || !adjuntoArchivo} onClick={() => adjuntarComprobanteCobro(p, adjuntoArchivo)}>{enProceso ? "Subiendo…" : "Subir"}</button>
                                        <button className="aq-link" onClick={() => { setAdjuntoPedido(null); setAdjuntoArchivo(null); }}>Cancelar</button>
                                      </span>
                                    ) : (
                                      <button className="aq-link" onClick={() => { setAdjuntoPedido(p.id); setAdjuntoArchivo(null); }}>📎 Adjuntar comprobante</button>
                                    )
                                  )}
                                  {p.cobro_cobrado && p.cobro_medio_pago && (
                                    <span className="aq-mini aq-muted">{medioPagoLabel(p.cobro_medio_pago)}{cuentasDinero.find((c) => c.id === p.cobro_cuenta_id) ? " → " + cuentasDinero.find((c) => c.id === p.cobro_cuenta_id).nombre : ""}</span>
                                  )}
                                  {p.cobro_cobrado && (
                                    fechaPagoEdit[p.id] !== undefined ? (
                                      <span className="aq-fecha-pago">
                                        <input type="date" value={fechaPagoEdit[p.id]} max={hoyCL()} onChange={(ev) => setFechaPagoEdit((prev) => ({ ...prev, [p.id]: ev.target.value }))} />
                                        <button className="aq-btn-sec" disabled={enProceso || !fechaPagoEdit[p.id]} onClick={() => guardarFechaPagoCobro(p, fechaPagoEdit[p.id])}>Guardar</button>
                                        <button className="aq-link" onClick={() => setFechaPagoEdit((prev) => { const n = { ...prev }; delete n[p.id]; return n; })}>Cancelar</button>
                                      </span>
                                    ) : (
                                      <button className="aq-link" title="Corregir la fecha en que el cliente pagó" onClick={() => setFechaPagoEdit((prev) => ({ ...prev, [p.id]: p.cobro_fecha_pago || (p.cobro_at ? new Date(p.cobro_at).toLocaleDateString("en-CA", { timeZone: "America/Santiago" }) : hoyCL()) }))}>
                                        {p.cobro_fecha_pago ? `Pagó el ${fechaCLTexto(p.cobro_fecha_pago)} ✎` : "Indicar fecha real de pago ✎"}
                                      </button>
                                    )
                                  )}
                                  {/* Nov-2026: se simplificó a Pagado / No pagado (sin abonos, recuperado ni intentos). */}
                                  {p.es_plan
                                    ? <button className="aq-link" onClick={() => verFacturaPlanCobro(p)}>Ver factura</button>
                                    : <button className="aq-link" onClick={() => abrirPedidoModal(p)}>Ver detalle</button>}
                                </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ===================== NUEVO PEDIDO ===================== */}
        {credsListas && !cargando && !errorCarga && vista === "nuevo" && (
          <>
            {/* Nº de pedido reservado */}
            <section className="aq-card aq-num-reserva">
              <div className="aq-num-main">
                <span className="aq-num-label">Nº de pedido</span>
                <strong className={"aq-num-valor" + (numeroReservado ? "" : " aq-num-pend")}>
                  {numeroReservado || (reservandoNum ? "Reservando…" : "—")}
                </strong>
              </div>
              <div className="aq-num-side">
                {errorReserva
                  ? <span className="aq-num-err">{errorReserva}</span>
                  : <span className="aq-mini">Reservado al iniciar. Úsalo como referencia para emitir el DTE antes de guardar.</span>}
                <button className="aq-link" disabled={reservandoNum} onClick={() => reservarNumero({ forzar: true })}>
                  {errorReserva ? "Reintentar" : (numeroReservado ? "Reservar otro" : "Reservar")}
                </button>
              </div>
            </section>

            {/* Cliente */}
            <section className="aq-card">
              <h2>Cliente</h2>
              {!cliente ? (
                <div className="aq-search">
                  <input
                    placeholder="Buscar por nombre, RUT o código"
                    value={buscarCliente}
                    onChange={(e) => setBuscarCliente(e.target.value)}
                    autoFocus
                  />
                  {resultadosBusqueda.length > 0 && (
                    <ul className="aq-results">
                      {resultadosBusqueda.map((r) => (
                        <li
                          key={r.cliente.id + "|" + (r.dom?.id || "")}
                          onClick={() => elegirCliente(r.cliente, r.dom?.id)}
                          className={r.cliente.bloqueado ? "aq-li-alerta" : ""}
                        >
                          <strong>{r.cliente.lista_negra ? "⛔ " : r.cliente.bloqueado ? "⚠ " : ""}{r.cliente.nombre}</strong>
                          <span>
                            {r.dom?.identificador_dt
                              ? r.dom.identificador_dt + " · " + (r.dom.etiqueta || r.dom.direccion || "")
                              : (r.cliente.rut || r.cliente.codigo_cliente)}
                            {r.cliente.es_empresa ? " · empresa" : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <>
                  <div className="aq-chosen">
                    <div>
                      <strong>{cliente.nombre}</strong>
                      <span>{cliente.rut || cliente.codigo_cliente}{cliente.es_empresa ? " · empresa" : ""}</span>
                      {rol === "distribuidor" && (
                        <span className="aq-mini">Datos fijos del distribuidor · {distChofer}{distIdentDt ? " · " + distIdentDt : ""}</span>
                      )}
                    </div>
                    {rol !== "distribuidor" && (
                      <button className="aq-link" onClick={() => { setCliente(null); setItems([]); setDescuentos([]); setAvisoRepetir(""); setAvisoDeuda(null); setSemaforoCli(null); setAvisoBidones(null); }}>
                        Cambiar
                      </button>
                    )}
                  </div>
                  {!emailValido(cliente.email) && (
                    <div className="aq-email-alert">
                      <strong>⚠ Sin email registrado</strong>
                      <p>Agrega un correo para enviarle la confirmación del pedido.</p>
                      <div className="aq-email-add">
                        <input
                          type="email"
                          placeholder="correo@cliente.cl"
                          value={emailNuevo}
                          onChange={(e) => setEmailNuevo(e.target.value)}
                        />
                        <button className="aq-btn-sec" disabled={!emailValido(emailNuevo) || guardandoEmail} onClick={guardarEmailCliente}>
                          {guardandoEmail ? "…" : "Guardar email"}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>

            {cliente && cliente.lista_negra && (
              <div className="aq-alerta-cliente">
                <strong>⛔ Lista negra · incobrable</strong>
                <p>{cliente.lista_negra_motivo || "Deuda declarada incobrable por decisión gerencial."}</p>
                <span>Este cliente no se atiende. No se pueden generar pedidos.</span>
              </div>
            )}

            {cliente && cliente.bloqueado && !cliente.lista_negra && (
              <div className="aq-alerta-cliente">
                <strong>⚠ Cliente con alerta</strong>
                <p>{cliente.motivo_bloqueo || "Cliente marcado para revisión."}</p>
                <span>Revisa antes de continuar con el pedido.</span>
              </div>
            )}

            {/* Resumen del cliente: deuda, comportamiento de pago y bidones en un solo vistazo */}
            {cliente && !cliente.lista_negra && rol !== "distribuidor" && (
              <section className={"aq-card aq-resumen-cli" + (semaforoCli?.moroso || cliente.pago_anticipado ? " moroso" : "")}>
                <div className="aq-resumen-head">
                  <h2>Resumen del cliente</h2>
                  {(semaforoCli?.moroso || cliente.pago_anticipado) && <span className="aq-resumen-tag">{cliente.pago_anticipado ? "Solo pago anticipado" : "Exigir pago anticipado"}</span>}
                </div>
                <div className="aq-resumen-grid">
                  <div className={"aq-resumen-tile " + (avisoDeuda ? "warn" : "ok")}>
                    <span className="aq-resumen-lbl">Deuda pendiente</span>
                    <strong>{avisoDeuda ? CLP(avisoDeuda.monto) : "Sin deuda"}</strong>
                    <em>{avisoDeuda ? `${avisoDeuda.guias.length} entrega(s): ${avisoDeuda.guias.join(", ")}${avisoDeuda.abonado > 0 ? ` · ya descontado abono de ${CLP(avisoDeuda.abonado)}` : ""}` : "Al día con sus entregas"}</em>
                  </div>
                  <div className={"aq-resumen-tile " + (semaforoCli ? ({ rojo: "bad", amarillo: "warn", verde: "ok" }[semaforoCli.cls] || "") : "ok")}>
                    <span className="aq-resumen-cara" role="img" aria-label="ánimo del comportamiento de pago">
                      {!semaforoCli ? "😊" : cliente.lista_negra ? "⛔" : ({ verde: "😊", amarillo: "😐", rojo: "😠" }[semaforoCli.cls] || "😐")}
                    </span>
                    <span className="aq-resumen-lbl">Comportamiento de pago</span>
                    <strong>{semaforoCli ? semaforoCli.label.split(" · ")[0] : "Sin historial de mora"}</strong>
                    <em>{semaforoCli ? (semaforoCli.label.split(" · ")[1] || "") : "Nunca quedó con pago pendiente"}</em>
                  </div>
                  <div className={"aq-resumen-tile " + (avisoBidones ? "info" : "ok")}>
                    <span className="aq-resumen-lbl">Bidones vacíos por retirar</span>
                    <strong>{avisoBidones ? `${avisoBidones.cantidad} bidón(es)` : "Ninguno"}</strong>
                    <em>{avisoBidones ? `${avisoBidones.detalle.length} entrega(s) · hasta ${avisoBidones.detalle[0]?.dias ?? 0} día(s)` : "No tiene envases pendientes"}</em>
                  </div>
                  <div className={"aq-resumen-tile " + (planPrepago || planProg ? "info" : "")}>
                    <span className="aq-resumen-lbl">Plan</span>
                    <strong>{planPrepago ? (planPrepago.cat?.nombre || planPrepago.plan_codigo) : planProg ? "Plan programado" : "Sin plan"}</strong>
                    <em>{!planPrepago && planProg ? `${planProg.recargas_entrega} recargas × ${planProg.entregas_mes}/mes · entregas ya agendadas hasta ${fechaCLTexto(planProg.fecha_termino)} · este pedido va aparte, a precio normal` : planPrepago
                      ? `Consumido ${Number(planPrepago.unidades_consumidas) || 0} de ${Number(planPrepago.unidades_compradas) || 0}${planPrepago.fecha_vencimiento ? " · vence " + fechaCLTexto(planPrepago.fecha_vencimiento) : ""} · se descuenta del plan`
                      : "Pedido normal"}</em>
                  </div>
                  {(() => {
                    const fs = fechaSug;
                    const dias = ["", "lunes", "martes", "miércoles", "jueves", "viernes"];
                    const fmt = (f) => f ? new Date(f + "T12:00:00").toLocaleDateString("es-CL", { weekday: "short", day: "2-digit", month: "short" }) : "—";
                    if (!fs) return (
                      <div className="aq-resumen-tile"><span className="aq-resumen-lbl">Entrega sugerida</span><strong>—</strong><em>Elige el domicilio</em></div>
                    );
                    if (fs.modo !== "calendario") return (
                      <div className="aq-resumen-tile ok">
                        <span className="aq-resumen-lbl">Entrega · {fs.comuna || "sin comuna"}</span>
                        <strong>{fs.modo === "a_pedido" ? "A pedido" : "Sin calendario"}</strong>
                        <em>{fs.modo === "a_pedido" ? "Fuera del calendario: entrega inmediata" : "La comuna no tiene día de ruta asignado"}</em>
                      </div>
                    );
                    const sg = fs.sugerida || {};
                    const cls = { ruta: "ok", vecina: "info", fuera_de_ruta: "warn" }[sg.motivo] || "";
                    const etiqueta = { ruta: "Día de ruta", vecina: "Ruta vecina", fuera_de_ruta: "Fuera de ruta" }[sg.motivo] || "";
                    return (
                      <div className={"aq-resumen-tile " + cls}>
                        <span className="aq-resumen-lbl">Entrega sugerida · {fs.comuna}</span>
                        <strong>{fmt(sg.fecha)}</strong>
                        <em>{etiqueta}{sg.detalle && sg.motivo !== "ruta" ? " · " + sg.detalle : ""}{sg.carga != null ? ` · ${sg.carga}/${fs.capacidad} bidones agendados` : ""}</em>
                        <em>Su ruta: {dias[fs.dia_ruta] || "—"} (próxima {fmt(fs.proxima_ruta)}) · corte {fs.hora_corte}</em>
                      </div>
                    );
                  })()}
                </div>
                {fechaSug?.modo === "calendario" && (fechaSug.opciones || []).length > 0 && (
                  <div className="aq-reparto-opc">
                    <span>Fechas posibles (máx. 2 días hábiles):</span>
                    {(fechaSug.opciones || []).map((o) => (
                      <button key={o.fecha} type="button"
                        className={"aq-btn-sec" + (String(fechaMin || "").slice(0, 10) === o.fecha ? " on" : "")}
                        onClick={() => elegirFechaReparto(o.fecha)}
                        title={o.detalle}>
                        {new Date(o.fecha + "T12:00:00").toLocaleDateString("es-CL", { weekday: "short", day: "2-digit" })} · {o.motivo === "ruta" ? "su ruta" : "vecina"} ({o.carga}/{fechaSug.capacidad})
                      </button>
                    ))}
                  </div>
                )}
                {fechaSug?.sugerida?.motivo === "fuera_de_ruta" && (
                  <p className="aq-resumen-nota">Piloto: no hay ruta de su comuna ni vecina dentro de 2 días hábiles. Se propone el primer día hábil y quedará registrado como excepción.</p>
                )}

                {cliente.pago_anticipado && (() => {
                  const nombre = String(cliente.nombre || "").split("/")[0].trim().split(" ")[0] || "";
                  const conDeuda = avisoDeuda && avisoDeuda.monto > 0;
                  const msg = conDeuda
                    ? `Hola ${nombre}, ¿cómo estás? Por un cambio en las políticas internas de Aquatrisq, ya no podemos dejar pedidos pendientes de pago. Para tomar tu nuevo pedido necesitamos primero el pago de lo pendiente (${CLP(avisoDeuda.monto)}) junto con el del pedido. Apenas lo recibamos, lo agendamos. ¡Gracias por tu comprensión!`
                    : `Hola ${nombre}, ¿cómo estás? Por un cambio en las políticas internas de Aquatrisq, los pedidos se despachan una vez recibido el pago. Te enviamos el monto para que transfieras y apenas lo recibamos lo agendamos. ¡Gracias!`;
                  return (
                    <div className="aq-resumen-nota bad">
                      <p><strong>Solo con pago anticipado.</strong> {cliente.pago_anticipado_motivo || "No se aceptan pagos posteriores."} {conDeuda ? "Tiene deuda pendiente: no se puede guardar el pedido hasta que pague." : "El pedido se despacha cuando el pago esté recibido."}</p>
                      <p style={{ whiteSpace: "pre-wrap", background: "rgba(255,255,255,.6)", borderRadius: 8, padding: "8px 10px", margin: "6px 0" }}>{msg}</p>
                      <button type="button" className="aq-btn-sec" onClick={async () => { try { await navigator.clipboard.writeText(msg); setResultado({ ok: true, msg: "Mensaje copiado: pégalo en WhatsApp." }); } catch { setResultado({ ok: false, msg: "No se pudo copiar; selecciona el texto y cópialo a mano." }); } }}>📋 Copiar mensaje para WhatsApp</button>
                    </div>
                  );
                })()}
                {semaforoCli?.moroso && !cliente.pago_anticipado && (
                  <p className="aq-resumen-nota bad">
                    Tiene historial de mora (más de 15 días en pagar, contados desde la entrega hasta la fecha real del pago). Se recomienda cobrar por adelantado antes de despachar.
                  </p>
                )}
                {avisoDeuda && !semaforoCli?.moroso && (
                  <p className="aq-resumen-nota">Puedes continuar, pero conviene gestionar la deuda en Cobranzas.</p>
                )}

                {avisoBidones && (
                  <div className="aq-resumen-bid">
                    {avisoBidones.detalle.map((b) => (
                      <div className="aq-resumen-bid-row" key={b.guia}>
                        <span>
                          Guía {b.guia}
                          <em>{b.fecha ? b.fecha.toLocaleDateString("es-CL", { day: "2-digit", month: "short" }) + " · " : ""}{b.dias} día(s){b.chofer ? " · " + b.chofer : ""}{b.agendado ? " · retiro agendado" : ""}</em>
                        </span>
                        <strong>{b.cantidad}</strong>
                      </div>
                    ))}
                    <label className="aq-check-inline">
                      <input type="checkbox" checked={retirarBidones} onChange={(e) => setRetirarBidones(e.target.checked)} />
                      Retirar estos {avisoBidones.cantidad} bidón(es) en esta entrega (se agrega como indicación al chofer)
                    </label>
                  </div>
                )}
              </section>
            )}

            {cliente && (
              <>
                {/* Repetir última compra (Bloque 5) */}
                <section className="aq-card aq-repetir">
                  <div className="aq-repetir-row">
                    <div>
                      <strong>Repetir última compra</strong>
                      <p className="aq-muted">Carga productos, cantidades, domicilio y forma de pago del último pedido de este cliente.</p>
                    </div>
                    <button className="aq-btn-sec" disabled={repitiendo} onClick={repetirUltimaCompra}>
                      {repitiendo ? "Cargando…" : "↻ Repetir"}
                    </button>
                  </div>
                  {avisoRepetir && (
                    <div className={"aq-result " + (avisoRepetir.startsWith("Error") ? "bad" : "ok")} style={{ marginTop: 10 }}>
                      {avisoRepetir}
                    </div>
                  )}
                </section>

                {/* Domicilio */}
                <section className="aq-card">
                  <h2>Domicilio de entrega</h2>
                  {domicilios.length === 0 ? (
                    <p className="aq-muted">Este cliente no tiene domicilios cargados.</p>
                  ) : (
                    <select value={domicilioId} onChange={(e) => setDomicilioId(e.target.value)}>
                      {domicilios.map((d) => (
                        <option key={d.id} value={d.id}>
                          {(d.etiqueta ? d.etiqueta + " · " : "") + (d.identificador_dt ? d.identificador_dt + " · " : "") + d.direccion + (d.comuna ? ", " + d.comuna : "")}
                          {d.es_principal ? " (principal)" : ""}
                        </option>
                      ))}
                    </select>
                  )}
                </section>

                {/* Plan prepago */}
                {planPrepago && planInfo && (
                  <section className={"aq-card aq-plan" + (planInfo.bloqueo ? " aq-plan-off" : "")}>
                    <div className="aq-plan-head">
                      <span className="aq-plan-tag">{planInfo.vencido ? "Cliente con plan vencido" : planInfo.saldo <= 0 ? "Cliente con plan consumido" : "Cliente con plan vigente"}</span>
                      <strong>{planPrepago.cat?.nombre || planPrepago.plan_codigo}</strong>
                    </div>
                    <div className="aq-plan-nums">
                      <div className="aq-plan-num-main"><b>{planInfo.unidadesMes} de {planInfo.maxMes}</b><span>del mes de {planInfo.nomMes}</span></div>
                      <div><b>{planPrepago.unidades_consumidas || 0} de {planPrepago.unidades_compradas}</b><span>consumidas del plan contratado</span></div>
                      <div><b>{planInfo.pedidosMes} de {planInfo.maxPedMes}</b><span>pedidos en {planInfo.nomMes}</span></div>
                    </div>
                    <p className="aq-plan-reglas">
                      Mínimo {planInfo.minPed} recargas por pedido · máximo {planInfo.maxMes} al mes en {planInfo.maxPedMes} pedidos
                      {planPrepago.fecha_vencimiento ? ` · vence ${fechaCLTexto(planPrepago.fecha_vencimiento)}` : ""}
                      {" · "}fuera del plan: ${planInfo.precioExc.toLocaleString("es-CL")} por recarga
                    </p>
                    <PlanFactura
                      key={planPrepago.id}
                      plan={planPrepago}
                      cat={planPrepago.cat}
                      rol={rol}
                      clienteEmail={cliente?.email}
                      onActualizado={(patch) => setPlanPrepago((x) => (x ? { ...x, ...patch } : x))}
                    />
                    {planInfo.bloqueo ? (
                      <div className="aq-plan-alerta">
                        <p><strong>{planInfo.bloqueo}</strong> Este pedido no usa el plan: las recargas se cobran a ${planInfo.precioExc.toLocaleString("es-CL")}.</p>
                        <button type="button" className="aq-btn" onClick={aplicarPrecioExcedente}>Comprar recargas a ${planInfo.precioExc.toLocaleString("es-CL")}</button>
                      </div>
                    ) : (
                      <>
                        <label className="aq-check">
                          <input type="checkbox" checked={consumePlan} onChange={(e) => setConsumePlan(e.target.checked)} />
                          Descontar este pedido del plan (quedan {planInfo.cupoMes} recarga(s) disponibles en {planInfo.nomMes})
                        </label>
                        {consumePlan ? (
                          <p className="aq-muted">
                            Este pedido descuenta <strong>{unidadesPlan}</strong> recarga(s) R20. Queda como "Plan PrePago": no se factura ni se cobra aparte.
                          </p>
                        ) : unidadesPlan > 0 && unidadesPlan < planInfo.minPed ? (
                          <p className="aq-muted">Un pedido de {unidadesPlan} recarga no usa el plan (mínimo {planInfo.minPed}): se cobra a ${planInfo.precioExc.toLocaleString("es-CL")}.</p>
                        ) : null}
                      </>
                    )}
                  </section>
                )}

                {/* Productos */}
                {rol !== "distribuidor" && (
                <section className="aq-card">
                  <div className="aq-row-head">
                    <h2>Productos</h2>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {!esPedidoRetiro && (
                        <button className="aq-btn-sec" onClick={prepararRetiro} title="Logística inversa: retiro de bidones vacíos, sin cobro">♻ Retiro de bidones</button>
                      )}
                      <button className="aq-btn-sec" onClick={agregarItem}>+ Agregar línea</button>
                    </div>
                  </div>
                  {esPedidoRetiro && (
                    <div className="aq-resumen-nota" style={{ background: "#e8f6fb", border: "1px solid #9fd3e6", color: "#0b5d7a", borderRadius: 10, padding: "10px 12px", margin: "0 0 10px" }}>
                      <strong>♻ Logística inversa · retiro de {bidonesARetirar} bidón(es) vacío(s)</strong><br />
                      Va a la ruta como una parada más, en $0: no suma a ventas ni a la meta, no pasa a cobranza y no genera boleta, factura ni correo al cliente.
                      {!avisoBidones && " El cliente no tiene bidones pendientes registrados: indica en la observación a qué corresponden (p. ej. cambio de domicilio)."}
                      {avisoBidones && (
                        <div style={{ marginTop: 8 }}>
                          <div style={{ fontWeight: 600, marginBottom: 4 }}>Bidones pendientes que devuelve (se descuentan al cerrar el retiro en DispatchTrack):</div>
                          {avisoBidones.detalle.map((b) => (
                            <label key={b.guia} className="aq-check-inline" style={{ display: "flex", gap: 8, alignItems: "center", margin: "2px 0" }}>
                              <input type="checkbox" checked={retiroGuias.includes(b.guia)} onChange={() => toggleRetiroGuia(b.guia)} />
                              <span>Guía {b.guia} · <strong>{b.cantidad}</strong> bidón(es){b.fecha ? " · " + b.fecha.toLocaleDateString("es-CL", { day: "2-digit", month: "short" }) : ""}</span>
                            </label>
                          ))}
                          <div style={{ marginTop: 4 }}>
                            Total a retirar: <strong>{bidonesARetirar}</strong> bidón(es)
                            {retiroGuias.length === 0 ? " (sin pendientes asociados)" : ""}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {items.length === 0 ? (
                    <p className="aq-muted">Agrega los productos del pedido.</p>
                  ) : (
                    <div className="aq-items">
                      {items.map((it) => {
                        const prod = productos.find((p) => p.id === it.producto_id);
                        const variable = prod?.precio_variable;
                        return (
                          <div className="aq-item" key={it.key}>
                            <select value={it.producto_id} onChange={(e) => cambiarProducto(it.key, e.target.value)}>
                              {productos.map((p) => (
                                <option key={p.id} value={p.id}>{p.codigo} · {p.nombre}</option>
                              ))}
                            </select>
                            <input
                              className="aq-num"
                              type="number"
                              min="0"
                              step="1"
                              value={it.cantidad}
                              onChange={(e) => cambiarCantidad(it.key, Number(e.target.value))}
                              aria-label="Cantidad"
                            />
                            <input
                              className="aq-num"
                              type="number"
                              min="0"
                              value={it.precio_unit}
                              onChange={(e) => cambiarPrecio(it.key, Number(e.target.value))}
                              aria-label="Precio unitario"
                              title={variable ? "Precio editable" : "Precio sugerido (editable)"}
                            />
                            <span className="aq-sub">{CLP(Math.round((it.cantidad || 0) * (it.precio_unit || 0)))}</span>
                            <button className="aq-x" onClick={() => quitarItem(it.key)} aria-label="Quitar">×</button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
                )}

                {/* Compra a proveedor: cantidades registradas en la app */}
                {esPedidoCompra && (
                <section className="aq-card aq-warn">
                  <h2>Las compras ahora van en el menú Compras</h2>
                  <p className="aq-muted" style={{ marginTop: 0 }}>
                    Desde nov-2026 las compras (generales y a proveedores) se registran en Aquatrisq y ya no se envían a DispatchTrack.
                    Quita la línea "Compra" de este pedido y regístrala allá.
                  </p>
                  <button className="aq-btn-sec" onClick={() => setVista("compras")}>Ir a Compras</button>
                </section>
                )}

                {/* Descuentos */}
                {rol !== "distribuidor" && !esPedidoRetiro && (
                <section className="aq-card">
                  <div className="aq-row-head">
                    <h2>Descuentos</h2>
                    <button className="aq-btn-sec" onClick={() => agregarDescuento()}>+ Agregar</button>
                  </div>
                  {descuentos.some((d) => d.abono_id) && (
                    <div className="aq-muted" style={{ marginBottom: 6 }}>
                      💚 Este cliente tiene un abono pendiente: ya quedó cargado abajo y se descuenta solo en este pedido.
                    </div>
                  )}
                  {descCliente.some((d) => d.tipo !== "abono_unico") && (
                    <div className="aq-suggest">
                      <span className="aq-muted">Sugeridos del cliente:</span>
                      {descCliente.filter((d) => d.tipo !== "abono_unico").map((d) => (
                        <button
                          key={d.id}
                          className="aq-chip"
                          onClick={() => agregarDescuento({ origen: "cliente", descripcion: d.motivo || d.tipo, monto: d.valor })}
                        >
                          {(d.motivo || d.tipo)} · {CLP(d.valor)}
                        </button>
                      ))}
                    </div>
                  )}
                  {descuentos.map((d) => (
                    <div className="aq-desc" key={d.key}>
                      <select value={d.origen} onChange={(e) => cambiarDescuento(d.key, "origen", e.target.value)}>
                        {ORIGENES_DESC.map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                      <input
                        placeholder="Descripción"
                        value={d.descripcion}
                        onChange={(e) => cambiarDescuento(d.key, "descripcion", e.target.value)}
                      />
                      <input
                        className="aq-num"
                        type="number"
                        min="0"
                        value={d.monto}
                        onChange={(e) => cambiarDescuento(d.key, "monto", Number(e.target.value))}
                        aria-label="Monto"
                      />
                      <button className="aq-x" onClick={() => quitarDescuento(d.key)} aria-label="Quitar">×</button>
                    </div>
                  ))}
                </section>
                )}

                {/* Documento y pago (no aplica a retiros de bidones) */}
                {rol !== "distribuidor" && !esPedidoRetiro && (
                <section className="aq-card">
                  <h2>Documento y pago</h2>
                  <div className="aq-grid">
                    <label>
                      Documento
                      <select value={tipoDocumento} onChange={(e) => setTipoDocumento(e.target.value)}>
                        {TIPOS_DOC.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </label>
                    {tipoDocumento !== "sin_documento" && (
                      <label className="aq-check-inline aq-full">
                        <input type="checkbox" checked={documentoInmediato} onChange={(e) => setDocumentoInmediato(e.target.checked)} />
                        Emitir {tipoDocumento} de inmediato <span className="aq-muted">(el cliente la pide con el pedido)</span>
                      </label>
                    )}
                    <label>
                      Forma de pago
                      <select value={tipoPago} onChange={(e) => setTipoPago(e.target.value)} disabled={consumePlan}>
                        {TIPOS_PAGO.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </label>
                    {tipoDocumento === "factura" && (
                      <label>
                        RUT facturación
                        <input value={rutFactura} onChange={(e) => setRutFactura(e.target.value)} placeholder="76.123.456-7" />
                      </label>
                    )}
                    <label>
                      Marca
                      <select value={marca} onChange={(e) => setMarca(e.target.value)}>
                        <option value="">—</option>
                        {MARCAS.map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </label>
                  </div>
                </section>
                )}

                {/* Entrega y notas */}
                {rol !== "distribuidor" && (
                <section className="aq-card">
                  <h2>Entrega</h2>
                  <div className="aq-grid">
                    <label>
                      Desde
                      <input type="datetime-local" value={fechaMin} onChange={(e) => { setFechaMin(e.target.value); setFechaManual(true); }} />
                    </label>
                    <label>
                      Hasta
                      <input type="datetime-local" value={fechaMax} onChange={(e) => { setFechaMax(e.target.value); setFechaManual(true); }} />
                    </label>
                    <label>
                      Chofer
                      <select value={creadoPor} onChange={(e) => setCreadoPor(e.target.value)} disabled={rol === "distribuidor"}>
                        <option value="">— Sin asignar —</option>
                        {(rol === "distribuidor" && distChofer && !CHOFERES.includes(distChofer)
                          ? [distChofer, ...CHOFERES]
                          : CHOFERES).map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </label>
                    <label>
                      N° DTE
                      <input value={nroDte} onChange={(e) => setNroDte(e.target.value)} placeholder="Ej: 1234" />
                    </label>
                  </div>
                  <label className="aq-full">
                    Observación
                    <textarea rows="2" value={observacion} onChange={(e) => setObservacion(e.target.value)} />
                  </label>
                  <label className="aq-check-inline aq-full">
                    <input type="checkbox" checked={esFine} onChange={(e) => { setEsFine(e.target.checked); if (e.target.checked) setEsFineMini(false); }} />
                    Pedido de Fine <span className="aq-muted">(despacho por cuenta de Fine · {CLP(800)} por ítem entregado)</span>
                  </label>
                  <label className="aq-check-inline aq-full">
                    <input type="checkbox" checked={esFineMini} onChange={(e) => { setEsFineMini(e.target.checked); if (e.target.checked) setEsFine(false); }} />
                    Pedido Fine Mini Market <span className="aq-muted">(despacho por cuenta de Fine · {CLP(400)} por ítem entregado)</span>
                  </label>
                </section>
                )}

                {/* Resumen */}
                <section className="aq-card aq-resumen">
                  {rol !== "distribuidor" && (
                    <>
                      <div className="aq-tot">
                        <span>Subtotal</span><span>{CLP(subtotal)}</span>
                      </div>
                      {totalDesc > 0 && (
                        <div className="aq-tot aq-tot-desc">
                          <span>Descuentos</span><span>−{CLP(totalDesc)}</span>
                        </div>
                      )}
                      <div className="aq-tot aq-tot-total">
                        <span>Total</span><span>{CLP(montoTotal)}</span>
                      </div>
                    </>
                  )}

                  {errorValidacion && <p className="aq-hint">{errorValidacion}</p>}

                  <button className="aq-btn" disabled={!!errorValidacion || guardando} onClick={guardarPedido}>
                    {guardando
                      ? (rol === "distribuidor" ? "Generando…" : "Guardando…")
                      : (rol === "distribuidor" ? "Generar Correlativo DT" : "Guardar pedido")}
                  </button>

                  {resultado && (
                    <div className={"aq-result " + (resultado.ok ? "ok" : "bad")}>
                      {resultado.msg}
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}
        {/* ===================== POPUP DETALLE / EDITAR PEDIDO ===================== */}
        {pedidoModal && (
          <div className="aq-modal-ov" onClick={() => setPedidoModal(null)}>
            <div className="aq-modal" onClick={(e) => e.stopPropagation()}>
              <div className="aq-modal-head">
                <div>
                  <strong>{pedidoModal.pedido.numero_guia || "Pedido"}</strong>
                  <span className="aq-tr-sub">
                    {(clientePorId[pedidoModal.pedido.cliente_id]?.nombre || "")}
                    {" · "}{CLP(pedidoModal.pedido.monto_total)}
                    {pedidoModal.pedido.por_cobrar ? " · Por cobrar" : ""}
                  </span>
                </div>
                <button className="aq-link" onClick={() => setPedidoModal(null)}>Cerrar ✕</button>
              </div>

              {/* Entrega DT */}
              {renderEntregaDT(pedidoModal.entrega)}

              {/* Editor de pedido (admin y operador) */}
              {pedidoEdit && (
                <div className="aq-modal-edit">
                  <strong>Editar pedido</strong>
                  <div className="aq-grid" style={{ marginTop: 10, gap: 8 }}>
                    <label>
                      Tipo de pago
                      <select value={pedidoEdit.tipo_pago} onChange={(e) => setPedidoEdit({ ...pedidoEdit, tipo_pago: e.target.value })}>
                        {TIPOS_PAGO.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </label>
                    <label>
                      Tipo de documento
                      <select value={pedidoEdit.tipo_documento} onChange={(e) => setPedidoEdit({ ...pedidoEdit, tipo_documento: e.target.value })}>
                        {TIPOS_DOC.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </label>
                    {pedidoEdit.tipo_documento !== "sin_documento" && (
                      <label className="aq-check-inline aq-full">
                        <input type="checkbox" checked={!!pedidoEdit.documento_inmediato} onChange={(e) => setPedidoEdit({ ...pedidoEdit, documento_inmediato: e.target.checked })} />
                        Emitir {pedidoEdit.tipo_documento} de inmediato
                      </label>
                    )}
                    <label className="aq-full">
                      Observación
                      <input type="text" value={pedidoEdit.observacion} onChange={(e) => setPedidoEdit({ ...pedidoEdit, observacion: e.target.value })} placeholder="Ej: cliente pagó con transferencia el 15/06" />
                    </label>
                    <label className="aq-check-inline aq-full">
                      <input type="checkbox" checked={!!pedidoEdit.es_fine} onChange={(e) => setPedidoEdit({ ...pedidoEdit, es_fine: e.target.checked, fine_minimarket: e.target.checked ? false : pedidoEdit.fine_minimarket })} />
                      Pedido de Fine <span className="aq-muted">({CLP(800)} por ítem)</span>
                    </label>
                    <label className="aq-check-inline aq-full">
                      <input type="checkbox" checked={!!pedidoEdit.fine_minimarket} onChange={(e) => setPedidoEdit({ ...pedidoEdit, fine_minimarket: e.target.checked, es_fine: e.target.checked ? false : pedidoEdit.es_fine })} />
                      Pedido Fine Mini Market <span className="aq-muted">({CLP(400)} por ítem)</span>
                    </label>
                  </div>

                  {/* Items editables */}
                  <div style={{ marginTop: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <strong style={{ fontSize: 13, color: "var(--navy)" }}>Productos / items</strong>
                      <button className="aq-link" style={{ fontSize: 12 }} onClick={() => setItemsModal((prev) => [...prev, { _key: Date.now(), nombre: "", codigo: "", cantidad: 1, precio_unit: 0, producto_id: null }])}>
                        + Agregar ítem
                      </button>
                    </div>
                    {itemsModal.map((l, idx) => (
                      <div key={l._key} className="aq-items-edit-row">
                        <input
                          value={l.nombre} placeholder="Nombre del producto"
                          style={{ flex: 2 }}
                          onChange={(e) => setItemsModal((prev) => prev.map((x, i) => i === idx ? { ...x, nombre: e.target.value } : x))}
                        />
                        <input
                          type="number" min="0" value={l.cantidad} placeholder="Qty"
                          style={{ width: 54 }}
                          onChange={(e) => setItemsModal((prev) => prev.map((x, i) => i === idx ? { ...x, cantidad: Number(e.target.value) } : x))}
                        />
                        <input
                          type="number" min="0" value={l.precio_unit} placeholder="$ unit"
                          style={{ width: 90 }}
                          onChange={(e) => setItemsModal((prev) => prev.map((x, i) => i === idx ? { ...x, precio_unit: Number(e.target.value) } : x))}
                        />
                        <span style={{ fontSize: 13, color: "var(--mid)", minWidth: 70, textAlign: "right" }}>
                          {CLP((l.cantidad || 0) * (l.precio_unit || 0))}
                        </span>
                        <button className="aq-link" style={{ color: "var(--bad)", fontSize: 20, lineHeight: 1, padding: "0 4px" }} onClick={() => setItemsModal((prev) => prev.filter((_, i) => i !== idx))}>×</button>
                      </div>
                    ))}
                    <div style={{ display: "flex", justifyContent: "flex-end", fontSize: 15, fontWeight: 700, color: "var(--navy)", marginTop: 8, gap: 8 }}>
                      <span>Total:</span>
                      <span>{CLP(itemsModal.reduce((s, l) => s + (l.cantidad || 0) * (l.precio_unit || 0), 0))}</span>
                    </div>
                  </div>

                  {errPed && <div className="aq-result bad" style={{ marginTop: 8 }}>{errPed}</div>}
                  {okPed && <div className="aq-result ok" style={{ marginTop: 8 }}>{okPed}</div>}
                  <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                    <button className="aq-btn" style={{ flex: 1 }} disabled={guardandoPed} onClick={guardarPedidoEdit}>
                      {guardandoPed ? "Guardando…" : "Guardar cambios"}
                    </button>
                    <button className="aq-btn-sec" style={{ flex: 1 }} disabled={enviandoDT} onClick={forzarEnvioDT} title="Reenvía a DispatchTrack con los datos actualizados">
                      {enviandoDT ? "Enviando…" : "🔄 Forzar envío a DT"}
                    </button>
                  </div>
                  <p className="aq-mini" style={{ marginTop: 6 }}>
                    {pedidoModal.pedido.estado_sync === "enviado_dt"
                      ? "✓ Ya enviado a DT" + (pedidoModal.pedido.enviado_at ? " · " + new Date(pedidoModal.pedido.enviado_at).toLocaleString("es-CL") : "")
                      : "⚠ Pendiente de envío a DispatchTrack"}
                  </p>
                </div>
              )}

              {/* Guía de despacho electrónica (Venta con Guía) — solo pedidos con factura */}
              {pedidoModal.pedido?.id && pedidoModal.pedido.tipo_documento === "factura" && (
                <GuiaDespachoBox pedidoId={pedidoModal.pedido.id} />
              )}

              {/* Gestión de cobro si corresponde */}
              {esPagoNo(pedidoModal.entrega) && (
                <div className="aq-modal-cobro">
                  <strong>{pedidoModal.pedido.cobro_cobrado ? "✓ Pagado" : "⚠ Entregado sin pago — por cobrar"}</strong>
                  <div className="aq-cob-badges" style={{ marginTop: 6 }}>
                    <span className={"aq-badge " + (pedidoModal.pedido.cobro_cobrado ? "ok" : "warn")}>{pedidoModal.pedido.cobro_cobrado ? "Pagado" + (pedidoModal.pedido.cobro_fecha_pago ? " el " + fechaCLTexto(pedidoModal.pedido.cobro_fecha_pago) : "") : "No pagado"}</span>
                  </div>
                  <button className="aq-btn-sec" style={{ marginTop: 10 }} onClick={() => { setPedidoModal(null); abrirCobranzas(); }}>
                    Ir a gestión de cobro →
                  </button>
                  {pedidoModal.pedido.cobro_cobrado && pedidoModal.pedido.cobro_respaldo_path && (
                    <button className="aq-link" style={{ marginTop: 6, display: "block" }} onClick={() => verRespaldoCobro(pedidoModal.pedido.cobro_respaldo_path)}>Ver comprobante</button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

const css = `

.aq-carga-dia { margin-top:14px; }
.aq-carga-dia-head { display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between; padding:8px 0; border-bottom:2px solid #e3f2fb; margin-bottom:8px; font-size:15px; }
.aq-carga-chips { display:flex; flex-wrap:wrap; gap:6px; }
.aq-chip-n { font-size:12px; font-weight:600; background:#e8f4fd; color:#0b6fb0; padding:3px 9px; border-radius:20px; }
.aq-chip-n.compra { background:#fff3e6; color:#a35a00; }
.aq-carga-chofer { border:1px solid #e6edf2; border-radius:12px; padding:10px 12px; margin-bottom:10px; background:#fff; }
.aq-carga-chofer-head { display:flex; justify-content:space-between; gap:8px; align-items:flex-start; }
.aq-carga-totales { display:flex; flex-wrap:wrap; gap:8px; margin-top:8px; }
.aq-carga-tot { display:flex; align-items:baseline; gap:6px; background:#f2f9ff; border-radius:10px; padding:6px 12px; font-size:13px; }
.aq-carga-tot .n { font-size:22px; font-weight:800; color:#0b6fb0; }
.aq-carga-tot.compra { background:#fff7ee; }
.aq-carga-tot.compra .n { color:#c46a00; }
.aq-carga-compras { margin-top:10px; padding-top:8px; border-top:1px dashed #e6edf2; }
.aq-carga-sub { font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:.04em; color:#8a6a3a; margin-bottom:4px; }
.aq-carga-edit { display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:8px; padding:8px 0; }
.aq-carga-edit label { display:flex; flex-direction:column; font-size:12px; gap:3px; }
.aq-carga-detalle { margin-top:6px; }
.aq-carga-gest { opacity:.55; }
@import url('https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,500;9..144,600&display=swap');
* { box-sizing: border-box; }
.aq { --navy:#1B2F6E; --blue:#5B8DB8; --ink:#1d2433; --muted:#6b7686; --line:#e3e8f0; --bg:#f4f6fb; --ok:#1f7a4d; --bad:#b3261e;
  font-family:'Hanken Grotesk',system-ui,sans-serif; color:var(--ink); background:var(--bg); min-height:100vh; }
.aq-header { background:var(--navy); color:#fff; padding:18px 20px; }
.aq-brand { display:flex; align-items:center; gap:14px; }
.aq-mark { font-size:30px; color:var(--blue); line-height:1; }
.aq-header h1 { font-family:'Fraunces',serif; font-weight:600; font-size:22px; margin:0; letter-spacing:.2px; }
.aq-header p { margin:0; font-size:13px; color:#c5d2e8; }
.aq-main { max-width:1200px; margin:0 auto; padding:18px 24px 60px; display:flex; flex-direction:column; gap:14px; }
.aq-card { background:#fff; border:1px solid var(--line); border-radius:14px; padding:16px 18px; }
.aq-card h2 { font-size:13px; text-transform:uppercase; letter-spacing:.08em; color:var(--navy); margin:0 0 12px; font-weight:700; }
.aq-row-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; }
.aq-row-head h2 { margin:0; }
.aq-muted { color:var(--muted); font-size:14px; margin:4px 0 0; }
input, select, textarea { font-family:inherit; font-size:15px; width:100%; padding:10px 12px; border:1px solid var(--line);
  border-radius:9px; background:#fff; color:var(--ink); }
input:focus, select:focus, textarea:focus { outline:2px solid var(--blue); outline-offset:0; border-color:var(--blue); }
.aq-search { position:relative; }
.aq-results { list-style:none; margin:6px 0 0; padding:6px; border:1px solid var(--line); border-radius:10px; background:#fff;
  position:absolute; left:0; right:0; z-index:5; box-shadow:0 8px 24px rgba(27,47,110,.12); }
.aq-results li { padding:9px 10px; border-radius:7px; cursor:pointer; display:flex; flex-direction:column; }
.aq-results li:hover { background:var(--bg); }
.aq-results li span { font-size:12px; color:var(--muted); }
.aq-li-alerta strong { color:var(--bad); }
.aq-alerta-cliente { background:#fdecea; border:1px solid #f3b4ad; border-left:4px solid var(--bad); border-radius:12px; padding:14px 16px; }
.aq-alerta-cliente strong { color:var(--bad); display:block; font-size:14px; }
.aq-alerta-cliente p { margin:6px 0 4px; color:var(--ink); font-size:15px; font-weight:600; }
.aq-alerta-cliente span { font-size:13px; color:var(--muted); }
.aq-chosen { display:flex; justify-content:space-between; align-items:center; }
.aq-chosen strong { display:block; }
.aq-chosen span { font-size:13px; color:var(--muted); }
.aq-link { background:none; border:none; color:var(--blue); font:inherit; cursor:pointer; text-decoration:underline; }
.aq-plan { border-color:var(--blue); background:#f3f8fc; }
.aq-plan p { margin:0 0 10px; font-size:14px; }
.aq-plan-head { display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px; }
.aq-plan-head strong { color:var(--navy, #1B2F6E); font-size:16px; }
.aq-plan-tag { background:var(--blue, #1d6fd8); color:#fff; font-size:12px; font-weight:700; padding:3px 10px; border-radius:999px; letter-spacing:.3px; }
.aq-plan-nums { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:10px; }
.aq-plan-nums div { background:#fff; border:1px solid #d6e4f2; border-radius:10px; padding:8px 10px; }
.aq-plan-num-main { border:2px solid var(--blue, #1d6fd8) !important; background:#eaf3ff !important; }
.aq-plan-nums b { display:block; font-size:18px; color:var(--navy, #1B2F6E); }
.aq-plan-nums span { font-size:12px; color:#5b7490; }
.aq-plan-reglas { font-size:12.5px !important; color:#5b7490; }
.aq-plan-alerta { background:#fff6e5; border:1px solid #f0c36d; border-radius:10px; padding:10px 12px; }
.aq-plan-alerta p { color:#7a4b00; }
.aq-plan-off { border-color:#f0c36d; }
.aq-plan-fact { background:#fff; border:1px solid #d6e4f2; border-radius:10px; padding:10px 12px; margin-bottom:10px; }
.aq-plan-fact-row { display:flex; gap:10px; align-items:flex-start; }
.aq-plan-fact-ico { font-size:20px; line-height:1.2; }
.aq-plan-fact-row strong { display:block; color:var(--navy, #1B2F6E); font-size:15px; }
.aq-plan-fact-sub { display:block; font-size:12.5px; color:#5b7490; }
.aq-plan-fact-acts { display:flex; gap:8px; flex-wrap:wrap; margin-top:8px; align-items:center; }
.aq-plan-fact-form { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-top:8px; }
.aq-plan-fact-form label { display:flex; flex-direction:column; font-size:12px; color:#5b7490; gap:3px; }
.aq-plan-fact-file, .aq-plan-fact-form .aq-plan-fact-acts { grid-column:1 / -1; }
.aq-plan-ficha { border:1px solid var(--blue, #1d6fd8); border-radius:12px; padding:14px; margin-top:14px; }
.aq-plan-peds { margin-top:6px; font-size:13px; }
.aq-plan-peds strong { display:block; color:var(--navy, #1B2F6E); margin-bottom:4px; }
.aq-plan-ped { display:grid; grid-template-columns:1fr 1.3fr 1fr; gap:6px; padding:5px 0; border-bottom:1px solid #e3ecf5; }
@media (max-width:600px){ .aq-plan-fact-form { grid-template-columns:1fr; } }
.aq-planes-cat { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
.aq-planes-cat-it { background:#f3f8fc; border:1px solid #d6e4f2; border-radius:10px; padding:10px 12px; font-size:12.5px; color:#5b7490; display:flex; flex-direction:column; gap:3px; }
.aq-planes-cat-it strong { color:var(--navy, #1B2F6E); font-size:14px; }
.aq-planes-filtro { display:flex; gap:6px; margin:6px 0 10px; }
.aq-planes-filtro button { border:1px solid #c9d9ea; background:#fff; border-radius:999px; padding:5px 14px; font-size:13px; cursor:pointer; }
.aq-planes-filtro button.on { background:var(--blue, #1d6fd8); color:#fff; border-color:var(--blue, #1d6fd8); }
.aq-planes-it { border:1px solid #d6e4f2; border-radius:12px; margin-bottom:8px; background:#fff; }
.aq-planes-it.open { border-color:var(--blue, #1d6fd8); }
.aq-planes-it-head { width:100%; display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; align-items:center; padding:10px 12px; background:none; border:0; text-align:left; cursor:pointer; }
.aq-planes-it-head strong { display:block; color:var(--navy, #1B2F6E); font-size:15px; }
.aq-planes-it-head span { font-size:12.5px; color:#5b7490; }
.aq-planes-it-nums { display:flex; gap:10px; flex-wrap:wrap; align-items:center; }
.aq-planes-it-nums b { color:var(--navy, #1B2F6E); font-size:14px; }
.aq-planes-est { padding:2px 9px; border-radius:999px; font-weight:700; font-size:11.5px !important; text-transform:capitalize; background:#e3f6ec; color:#0f7a45 !important; }
.aq-planes-est.agotado, .aq-planes-est.vencido { background:#fff1dd; color:#9a5b00 !important; }
.aq-planes-fac { padding:2px 9px; border-radius:999px; font-size:11.5px !important; font-weight:700; }
.aq-planes-fac.ok { background:#e6f0ff; color:#1d4fb8 !important; }
.aq-planes-fac.warn { background:#fff6e5; color:#9a5b00 !important; }
.aq-planes-fac.pend { background:#ffe9ec; color:#b4233c !important; }
.aq-planes-it-body { padding:0 12px 12px; }
.aq-planes-form { border:2px solid var(--blue, #1d6fd8); border-radius:12px; padding:14px; margin-bottom:14px; background:#f7fbff; display:flex; flex-direction:column; gap:6px; }
.aq-planes-form h3 { margin:0 0 4px; color:var(--navy, #1B2F6E); }
.aq-planes-form label { font-size:12.5px; color:#5b7490; display:flex; flex-direction:column; gap:3px; }
.aq-planes-res { border:1px solid #d6e4f2; border-radius:10px; background:#fff; max-height:260px; overflow:auto; }
.aq-planes-res button { display:flex; justify-content:space-between; width:100%; padding:8px 10px; border:0; border-bottom:1px solid #eef3f8; background:none; cursor:pointer; text-align:left; gap:8px; }
.aq-planes-res button:hover { background:#eef5ff; }
.aq-planes-res span { color:#5b7490; font-size:12.5px; }
.aq-planes-cli { display:flex; justify-content:space-between; align-items:center; background:#fff; border:1px solid #d6e4f2; border-radius:10px; padding:8px 10px; }
.aq-planes-cli strong { display:block; color:var(--navy, #1B2F6E); }
.aq-planes-cli span { font-size:12.5px; color:#5b7490; }
.aq-planes-opc { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
.aq-planes-opc button { border:1px solid #c9d9ea; background:#fff; border-radius:10px; padding:10px; cursor:pointer; display:flex; flex-direction:column; gap:2px; }
.aq-planes-opc button.on { border:2px solid var(--blue, #1d6fd8); background:#eaf3ff; }
.aq-planes-opc strong { color:var(--navy, #1B2F6E); }
.aq-planes-opc span { font-size:12px; color:#5b7490; }
.aq-planes-grid { display:grid; grid-template-columns:1fr 1fr; gap:8px; align-items:end; margin-top:6px; }
.aq-planes-resumen { display:flex; flex-direction:column; font-size:13px; color:#5b7490; }
.aq-planes-resumen b { color:var(--navy, #1B2F6E); }
@media (max-width:600px){ .aq-planes-cat, .aq-planes-opc, .aq-planes-grid { grid-template-columns:1fr; } }
.aq-deuda-ant { display:inline-block; margin-left:8px; padding:1px 8px; border-radius:999px; background:#fff1dd; color:#9a5b00; font-size:11.5px; font-weight:700; vertical-align:middle; }
.aq-plan-ok { background:#eaf3ff; border-left:4px solid var(--blue, #1d6fd8); padding:8px 12px; border-radius:6px; font-size:14px; }
@media (max-width:600px){ .aq-plan-nums { grid-template-columns:1fr 1fr 1fr; } .aq-plan-nums b { font-size:15px; } }
.aq-check { display:flex; align-items:center; gap:8px; font-size:14px; cursor:pointer; }
.aq-check input { width:auto; }
.aq-items { display:flex; flex-direction:column; gap:8px; }
.aq-item { display:grid; grid-template-columns: 1fr 70px 92px 84px 28px; gap:8px; align-items:center; }
.aq-item-ficha { display:flex; align-items:center; gap:10px; font-size:12px; color:var(--muted); margin:2px 0 6px; }
.aq-item-ficha .aq-check { font-size:12px; }
.aq-item-ficha .aq-link { font-size:12px; }
.aq-num { text-align:right; }
.aq-sub { font-size:14px; font-weight:600; text-align:right; }
.aq-x { width:28px; height:28px; border-radius:7px; border:1px solid var(--line); background:#fff; color:var(--bad);
  font-size:18px; line-height:1; cursor:pointer; padding:0; }
.aq-x:hover { background:#fdecea; }
.aq-btn-sec { background:#fff; border:1px solid var(--blue); color:var(--navy); font:inherit; font-weight:600; font-size:13px;
  padding:7px 12px; border-radius:9px; cursor:pointer; }
.aq-btn-sec:hover { background:#eef4fa; }
.aq-suggest { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:10px; }
.aq-chip { border:1px dashed var(--blue); background:#f3f8fc; color:var(--navy); font:inherit; font-size:12px; padding:5px 10px;
  border-radius:20px; cursor:pointer; }
.aq-desc { display:grid; grid-template-columns: 120px 1fr 100px 28px; gap:8px; align-items:center; margin-top:8px; }
.aq-grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
.aq-grid label, .aq-full { display:flex; flex-direction:column; gap:5px; font-size:13px; color:var(--muted); font-weight:500; }
.aq-full { margin-top:12px; }
.aq-resumen { position:sticky; bottom:0; }
.aq-tot { display:flex; justify-content:space-between; font-size:15px; padding:4px 0; }
.aq-tot-desc { color:var(--bad); }
.aq-tot-total { font-size:19px; font-weight:700; color:var(--navy); border-top:1px solid var(--line); margin-top:6px; padding-top:10px; }
.aq-hint { color:var(--bad); font-size:13px; margin:8px 0 0; }
.aq-btn { width:100%; margin-top:14px; background:var(--navy); color:#fff; border:none; font:inherit; font-weight:700; font-size:16px;
  padding:14px; border-radius:11px; cursor:pointer; }
.aq-btn:hover:not(:disabled) { background:#16265a; }
.aq-btn:disabled { opacity:.5; cursor:not-allowed; }
.aq-result { margin-top:12px; padding:11px 13px; border-radius:9px; font-size:14px; }
.aq-result.ok { background:#e8f5ee; color:var(--ok); }
.aq-result.bad { background:#fdecea; color:var(--bad); }
.aq-warn { background:#fff7e6; border-color:#f0d8a0; color:#7a5a00; }
.aq-error { background:#fdecea; border-color:#f3c4bf; color:var(--bad); }
code { background:#eef1f7; padding:1px 5px; border-radius:5px; font-size:13px; }

/* Logo + navegación */
.aq-logo { width:42px; height:42px; border-radius:10px; background:#fff; object-fit:contain; padding:3px; }
.aq-header { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; padding:14px 24px; }
.aq-nav { display:flex; gap:6px; max-width:760px; flex-wrap:wrap; align-items:center; }
.aq-nav button { background:rgba(255,255,255,.12); color:#dce6f6; border:none; font:inherit; font-weight:600; font-size:13px;
  padding:7px 13px; border-radius:9px; cursor:pointer; }
.aq-nav button:hover { background:rgba(255,255,255,.2); }
.aq-nav button.on { background:#fff; color:var(--navy); }
.aq-user { display:flex; align-items:center; gap:8px; color:#c5d2e8; font-size:12px; margin-left:6px; flex-wrap:wrap; }
.aq-nav .aq-user button.aq-logout,
.aq-nav button.aq-logout {
  background:rgba(255,255,255,.18); color:#fff; border:1px solid rgba(255,255,255,.5); font:inherit; font-size:12px; font-weight:700;
  padding:6px 12px; border-radius:8px; cursor:pointer; letter-spacing:.2px;
}
.aq-nav .aq-user button.aq-logout:hover,
.aq-nav button.aq-logout:hover { background:#fdecea; color:var(--bad); border-color:#f3b4ad; }

@media (max-width:768px) {
  .aq-header { padding:12px 14px; }
  .aq-nav { width:100%; max-width:none; }
  .aq-user { width:100%; justify-content:space-between; margin-left:0; padding-top:6px; margin-top:4px; border-top:1px solid rgba(255,255,255,.15); }
}

/* Login */
.aq-login-wrap { min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; }
.aq-login { background:#fff; border:1px solid var(--line); border-radius:16px; padding:28px 26px; width:100%; max-width:360px;
  display:flex; flex-direction:column; text-align:center; }
.aq-logo-big { width:84px; height:84px; object-fit:contain; margin:0 auto 8px; }
.aq-login h1 { font-family:'Fraunces',serif; font-weight:600; font-size:24px; color:var(--navy); margin:0; }
.aq-login-sub { color:var(--muted); font-size:14px; margin:2px 0 18px; }
.aq-login label { text-align:left; margin-top:0; margin-bottom:12px; }
.aq-login .aq-btn { margin-top:4px; }

/* Período */
.aq-period { display:flex; align-items:center; justify-content:space-between; }
.aq-per-nav { width:38px; height:38px; border-radius:9px; border:1px solid var(--line); background:#fff; color:var(--navy);
  font-size:22px; line-height:1; cursor:pointer; }
.aq-per-nav:disabled { opacity:.4; cursor:not-allowed; }
.aq-per-label { text-align:center; }
.aq-per-label span { display:block; font-size:11px; text-transform:uppercase; letter-spacing:.08em; color:var(--muted); }
.aq-per-label strong { font-family:'Fraunces',serif; font-size:20px; color:var(--navy); }

/* KPIs (clicables = filtro) */
.aq-kpis { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; }
.aq-kpi { background:#fff; border:1px solid var(--line); border-radius:14px; padding:14px; text-align:left; }
.aq-kpi span { display:block; font-size:12px; color:var(--muted); margin-bottom:2px; }
.aq-kpi strong { font-family:'Fraunces',serif; font-size:26px; color:var(--navy); line-height:1; }
.aq-kpi-btn { cursor:pointer; font:inherit; transition:border-color .12s, box-shadow .12s; }
.aq-kpi-btn:hover { border-color:var(--blue); }
.aq-kpi-btn.on { border-color:var(--navy); box-shadow:inset 0 0 0 1px var(--navy); }
.aq-kpi-btn.on::after { content:""; display:block; height:3px; width:24px; background:var(--navy); border-radius:2px; margin-top:8px; }

/* Tarjetas de monto */
.aq-money { display:grid; grid-template-columns:2fr 1fr; gap:10px; margin-top:10px; }
.aq-money-card { border-radius:14px; padding:16px 18px; }
.aq-efch-wrap { display:block; }
.aq-efch { background:#fff; border:1px solid #dbe6f3; border-left:5px solid #185FA5; border-radius:14px; padding:14px 18px; }
.aq-efch-cab { display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap; }
.aq-efch-tit { display:block; font-weight:800; color:#1f2d6b; font-size:15px; }
.aq-efch-sub { display:block; font-size:12px; color:#6b7a90; margin-top:2px; }
.aq-efch-btns { display:flex; gap:6px; flex-wrap:wrap; }
.aq-efch-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(200px, 1fr)); gap:10px; margin-top:12px; }
.aq-efch-total, .aq-efch-p { border-radius:12px; padding:10px 14px; display:flex; flex-direction:column; gap:2px; }
.aq-efch-total { background:#185FA5; color:#fff; }
.aq-efch-total span { font-size:12px; opacity:.9; }
.aq-efch-total strong { font-size:24px; font-weight:900; }
.aq-efch-p { background:#f3f8fe; border:1px solid #dbe6f3; color:#1f2d6b; }
.aq-efch-p span { font-size:13px; font-weight:700; }
.aq-efch-p strong { font-size:20px; font-weight:900; color:#185FA5; }
.aq-efch-p em { font-style:normal; font-size:11px; color:#6b7a90; }
.aq-efch-p.vacio { justify-content:center; font-size:13px; color:#6b7a90; }
button.aq-efch-p { font:inherit; text-align:left; cursor:pointer; }
.aq-efch-p.sel { background:#185FA5; border-color:#185FA5; color:#fff; }
.aq-efch-p.sel strong, .aq-efch-p.sel span { color:#fff; }
.aq-efch-p.sel em { color:#dbe9f8; }
.aq-prov-otros-ico { display:flex; align-items:center; justify-content:center; width:52px; height:52px; border-radius:50%; background:#e8f1fb; color:#185FA5; font-size:26px; font-weight:900; }
.aq-prov-sub { padding-top:6px; }
.aq-prov-anidada { box-shadow:none; border:1px solid #dbe6f3; margin:8px 0; }
.aq-efch-neg { display:block; margin-top:4px; padding:6px 8px; border-radius:8px; background:#fdecec; color:#b42318 !important; font-style:normal; font-size:12px; font-weight:600; }
.aq-efch-mes-tit { margin:14px 0 4px; font-size:12px; font-weight:800; color:#1f2d6b; text-transform:uppercase; letter-spacing:.04em; }
.aq-efch strong.neg { color:#d63b3a; }
.aq-efch-mes { margin-top:12px; overflow-x:auto; }
.aq-efch-mes table { width:100%; border-collapse:collapse; font-size:12.5px; }
.aq-efch-mes th { text-align:right; color:#6b7a90; font-weight:600; padding:6px 8px; border-bottom:1px solid #dbe6f3; white-space:nowrap; }
.aq-efch-mes td { text-align:right; padding:6px 8px; border-bottom:1px solid #eef3f9; color:#1f2d6b; white-space:nowrap; }
.aq-efch-mes th:first-child, .aq-efch-mes td:first-child { text-align:left; }
.aq-efch-mes td.pos { color:#0F6E56; }
.aq-efch-mes td.neg { color:#b4483a; }
.aq-efch-mes strong { color:#185FA5; }
.aq-efch-total strong.neg { color:#ffd7d6; }
.aq-money-card span { display:block; font-size:12px; margin-bottom:2px; }
.aq-money-card strong { font-family:'Fraunces',serif; font-size:28px; line-height:1; }
.aq-money-card.navy { background:var(--navy); }
.aq-money-card.navy span { color:#c5d2e8; }
.aq-money-card.navy strong { color:#fff; }
.aq-money-card.cobrar { background:#fff7e6; border:1px solid #f0d8a0; }
.aq-money-card.cobrar span { color:#7a5a00; }
.aq-money-card.cobrar strong { color:#8a6400; }

/* Dashboard gerencial: grilla y gráficos de barras */
.aq-grid2 { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
.aq-bars { display:flex; align-items:flex-end; gap:10px; height:200px; padding-top:8px; }
.aq-bar-col { flex:1; display:flex; flex-direction:column; align-items:center; height:100%; }
.aq-bar-val { font-size:11px; color:var(--muted); height:16px; white-space:nowrap; }
.aq-bar-track { flex:1; width:100%; display:flex; align-items:flex-end; }
.aq-bar-fill { width:100%; background:var(--navy); border-radius:7px 7px 0 0; min-height:3px; transition:height .3s; }
.aq-bar-lab { font-size:12px; font-weight:600; color:var(--ink); margin-top:6px; }
.aq-bar-sub { font-size:11px; color:var(--muted); }
/* Evolución combinada (barras de ingresos + línea de pedidos) */
.aq-evol-leg { display:flex; gap:18px; font-size:12px; color:var(--muted); margin-bottom:8px; }
.aq-evol-leg-i { display:flex; align-items:center; gap:6px; }
.aq-evol-sw { width:12px; height:12px; display:inline-block; }
.aq-evol-sw.bar { background:var(--navy); border-radius:3px; }
.aq-evol-sw.line { background:#0fae8e; border-radius:50%; }
.aq-evol-svg { display:block; width:100%; height:auto; }
.aq-evol-axis { stroke:var(--line); stroke-width:1; }
.aq-evol-bar { fill:var(--navy); }
.aq-evol-vbar { fill:var(--navy); font-size:10px; font-weight:600; text-anchor:middle; }
.aq-evol-xlab { fill:var(--ink); font-size:11px; font-weight:600; text-anchor:middle; }
.aq-evol-xsub { fill:var(--muted); font-size:10px; text-anchor:middle; }
.aq-evol-pline { fill:none; stroke:#0fae8e; stroke-width:2.5; stroke-linejoin:round; }
.aq-evol-dot { fill:#0fae8e; stroke:#fff; stroke-width:1.5; }
/* Encabezado de tarjeta con control y toggle torta/barras */
.aq-card-head { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px; }
.aq-card-head h2 { margin:0; }
.aq-toggle { display:inline-flex; border:1px solid var(--line); border-radius:8px; overflow:hidden; }
.aq-toggle button { border:none; background:#fff; color:var(--muted); font-size:12px; padding:5px 11px; cursor:pointer; }
.aq-toggle button.on { background:var(--navy); color:#fff; }
/* Mix como dona */
.aq-torta { display:flex; gap:18px; align-items:center; flex-wrap:wrap; }
.aq-torta-svg { position:relative; width:140px; height:140px; flex:0 0 auto; }
.aq-torta-centro { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; pointer-events:none; }
.aq-torta-centro strong { font-family:'Fraunces',serif; font-size:24px; color:var(--navy); line-height:1; }
.aq-torta-centro span { font-size:11px; color:var(--muted); }
.aq-torta-leg { flex:1 1 220px; min-width:200px; display:flex; flex-direction:column; }
.aq-torta-leg-i { display:flex; align-items:center; gap:8px; font-size:13px; padding:5px 0; border-bottom:0.5px solid var(--line); }
.aq-torta-leg-i:last-child { border-bottom:none; }
.aq-torta-pt { width:11px; height:11px; border-radius:3px; flex:0 0 auto; }
.aq-torta-nom { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.aq-torta-pct { font-weight:600; color:var(--navy); }
.aq-torta-det { color:var(--muted); font-size:12px; white-space:nowrap; }
.aq-hbars { display:flex; flex-direction:column; gap:11px; }
.aq-hbar-head { display:flex; justify-content:space-between; align-items:baseline; gap:8px; margin-bottom:4px; }
.aq-hbar-name { font-size:13px; color:var(--ink); font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.aq-hbar-num { font-size:12px; color:var(--muted); white-space:nowrap; }
.aq-hbar-track { background:var(--bg); border-radius:6px; height:12px; overflow:hidden; }
.aq-hbar-fill { height:100%; background:var(--blue); border-radius:6px; min-width:3px; transition:width .3s; }
.aq-hbar-fill.alt { background:#5dbf9e; }
/* Mapa de comunas (Leaflet) */
.aq-mapa { height:340px; width:100%; border-radius:12px; overflow:hidden; border:1px solid var(--line); z-index:0; }
.aq-mapa .leaflet-container { font:inherit; }
.aq-comuna-list { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }
.aq-comuna-chip { font-size:12px; background:#f0f7ff; border:1px solid var(--line); border-radius:999px; padding:3px 10px; color:var(--ink); }
.aq-comuna-chip strong { color:var(--navy); margin-left:2px; }
/* Encabezado del Nº de pedido reservado */
.aq-num-reserva { display:flex; justify-content:space-between; align-items:center; gap:14px; flex-wrap:wrap; background:#f0f7ff; border:1px solid #cfe2ff; }
.aq-num-main { display:flex; flex-direction:column; }
.aq-num-label { font-size:12px; color:var(--muted); }
.aq-num-valor { font-family:'Fraunces',serif; font-size:30px; color:var(--navy); line-height:1.1; letter-spacing:.5px; }
.aq-num-valor.aq-num-pend { color:var(--muted); }
.aq-num-side { display:flex; flex-direction:column; align-items:flex-end; gap:4px; text-align:right; }
.aq-num-err { color:var(--bad); font-size:12px; max-width:280px; }
@media (max-width:700px) { .aq-grid2 { grid-template-columns:1fr; } }

/* Buscador de pedidos */
.aq-buscar-ped { margin-bottom:10px; }

/* Tabla de pedidos */
.aq-tabla { display:flex; flex-direction:column; }
.aq-tr { display:grid; grid-template-columns:1fr auto 110px 70px; gap:10px; align-items:center; padding:11px 4px;
  border-bottom:1px solid var(--line); font-size:14px; }
.aq-tr:last-child { border-bottom:none; }
.aq-tr:hover { background:var(--bg); }
.aq-tr-main { min-width:0; }
.aq-tr-main strong { display:block; color:var(--ink); font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.aq-tr-sub { font-size:12px; color:var(--muted); }
.aq-tr-fecha { font-size:13px; color:var(--muted); white-space:nowrap; }
.aq-tr-monto { font-weight:600; text-align:right; white-space:nowrap; }
.aq-pc { font-style:normal; font-size:10px; font-weight:700; color:#8a6400; background:#fff7e6; border:1px solid #f0d8a0;
  padding:1px 4px; border-radius:5px; margin-left:5px; }
.aq-badge { font-size:11px; font-weight:700; text-align:center; padding:3px 8px; border-radius:20px; }
.aq-badge.ok { background:#e8f5ee; color:var(--ok); }
.aq-badge.warn { background:#fff7e6; color:#7a5a00; }

/* Confirmación */
.aq-confirm-head { display:flex; align-items:center; gap:12px; margin-bottom:12px; }
.aq-check-ico { width:34px; height:34px; border-radius:50%; background:var(--ok); color:#fff; display:flex; align-items:center;
  justify-content:center; font-size:18px; font-weight:700; }
.aq-confirm h2 { margin:0; color:var(--navy); font-size:18px; text-transform:none; letter-spacing:0; }
.aq-confirm-msg { font-family:inherit; font-size:14px; line-height:1.5; white-space:pre-wrap; background:#f3f8fc;
  border:1px solid var(--line); border-radius:11px; padding:14px; color:var(--ink); margin:0; }
.aq-email-line { margin-top:12px; font-size:14px; padding:9px 12px; border-radius:9px; }
.aq-email-line.ok { background:#e8f5ee; color:var(--ok); }
.aq-email-line.warn { background:#fff7e6; color:#7a5a00; }
.aq-email-line.muted { background:var(--bg); color:var(--muted); }
.aq-confirm-acts { display:flex; gap:10px; margin-top:16px; }
.aq-confirm-acts .aq-btn { width:auto; flex:1; margin-top:0; }
.aq-confirm-acts .aq-btn-sec { flex:1; }

/* Alerta de email faltante */
.aq-email-alert { margin-top:12px; background:#fff7e6; border:1px solid #f0d8a0; border-left:4px solid #e0a300; border-radius:11px; padding:12px 14px; }
.aq-email-alert strong { color:#7a5a00; display:block; font-size:14px; }
.aq-email-alert p { margin:4px 0 10px; font-size:13px; color:#7a5a00; }
.aq-email-add { display:flex; gap:8px; }
.aq-email-add input { flex:1; }
.aq-email-add .aq-btn-sec { white-space:nowrap; }

@media (max-width:560px) {
  .aq-grid { grid-template-columns:1fr; }
  .aq-dom-edit .aq-grid, .aq-modal-edit .aq-grid { grid-template-columns:1fr; }
  .aq-item { grid-template-columns: 1fr 56px 80px 28px; }
  .aq-item .aq-sub { display:none; }
  .aq-desc { grid-template-columns: 1fr 80px 28px; }
  .aq-desc select { grid-column:1 / -1; }
  .aq-kpis { grid-template-columns:repeat(2,1fr); }
  .aq-money { grid-template-columns:1fr; }
  .aq-tr { grid-template-columns:1fr 70px 60px; row-gap:2px; }
  .aq-tr-fecha { display:none; }
  .aq-tr-monto { grid-column:2 / 3; }
}
/* Mantenedores (Bloque 4) */
.aq-subtabs { display:flex; gap:6px; flex-wrap:wrap; }
.aq-subtabs button { background:#fff; border:1px solid var(--line); color:var(--muted); font:inherit; font-weight:600; font-size:13px;
  padding:8px 16px; border-radius:10px; cursor:pointer; }
.aq-subtabs button:hover { border-color:var(--blue); color:var(--navy); }
.aq-subtabs button.on { background:var(--navy); color:#fff; border-color:var(--navy); }
.aq-list { display:flex; flex-direction:column; margin-top:4px; }
.aq-list-row { display:grid; grid-template-columns:1fr auto auto auto; gap:10px; align-items:center; padding:11px 4px;
  border-bottom:1px solid var(--line); }
.aq-list-row:last-child { border-bottom:none; }
.aq-list-row.off { opacity:.62; }
.aq-list-main { min-width:0; }
.aq-list-main strong { display:block; color:var(--ink); font-weight:600; }
.aq-list-main span { font-size:12px; color:var(--muted); }
.aq-list-row .aq-btn-sec { padding:6px 11px; }
.aq-mant-acts { display:flex; gap:10px; align-items:center; margin-top:14px; flex-wrap:wrap; }
.aq-mant-acts .aq-btn { width:auto; flex:1; min-width:180px; margin-top:0; }
.aq-btn-danger { background:#fff; border:1px solid #f3b4ad; color:var(--bad); font:inherit; font-weight:600; font-size:14px;
  padding:13px 18px; border-radius:11px; cursor:pointer; }
.aq-btn-danger:hover { background:#fdecea; }
.aq-checks { display:flex; flex-wrap:wrap; gap:18px; margin-top:12px; }

/* Repetir última compra (Bloque 5) */
.aq-repetir { border-color:var(--blue); background:#f3f8fc; }
.aq-repetir-row { display:flex; justify-content:space-between; align-items:center; gap:12px; }
.aq-repetir-row strong { color:var(--navy); }
.aq-repetir-row p { margin:2px 0 0; }
.aq-repetir-row .aq-btn-sec { white-space:nowrap; }

@media (max-width:560px) {
  .aq-list-row { grid-template-columns:1fr auto; row-gap:8px; }
  .aq-list-row .aq-badge { grid-column:2; }
  .aq-list-row .aq-btn-sec { grid-column:span 1; }
  .aq-repetir-row { flex-direction:column; align-items:stretch; }
}
.aq-mini { font-size:11px; color:var(--muted); font-weight:500; margin-top:3px; }
.aq-badge.bad { background:#fdecea; color:var(--bad); }
input:disabled { background:#f1f3f8; color:var(--muted); cursor:not-allowed; }

/* Historial de pedidos del cliente */
.aq-hist { margin-top:16px; border-top:1px solid var(--line); padding-top:14px; }
.aq-hist-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; }
.aq-hist-head h3 { margin:0; font-size:13px; text-transform:uppercase; letter-spacing:.08em; color:var(--navy); font-weight:700; }
.aq-hist-ped { border-bottom:1px solid var(--line); }
.aq-hist-ped:last-child { border-bottom:none; }
.aq-hist-row { display:grid; grid-template-columns:1fr auto 92px 18px; gap:10px; align-items:center; padding:11px 4px; cursor:pointer; }
.aq-hist-row:hover { background:var(--bg); }
.aq-hist-main { min-width:0; }
.aq-hist-main strong { display:block; color:var(--ink); }
.aq-hist-caret { color:var(--muted); font-size:12px; text-align:center; }
.aq-hist-det { padding:4px 6px 14px; }
.aq-hist-items { list-style:none; margin:0 0 8px; padding:0; }
.aq-hist-items li { display:flex; justify-content:space-between; gap:10px; font-size:14px; padding:4px 0; border-bottom:1px dashed var(--line); }
.aq-hist-items li:last-child { border-bottom:none; }
.aq-hist-pod { background:#f3f8fc; border:1px solid var(--line); border-radius:10px; padding:10px 12px; font-size:13px; color:var(--ink); }
.aq-hist-pod strong { display:block; color:var(--navy); margin-bottom:4px; font-size:12px; text-transform:uppercase; letter-spacing:.06em; }
.aq-hist-pod > div { margin:2px 0; }
.aq-hist-form { margin-top:6px; }
.aq-hist-form em { color:var(--muted); font-style:normal; }
@media (max-width:560px) { .aq-hist-row { grid-template-columns:1fr auto 18px; } .aq-hist-row .aq-badge { display:none; } }

/* Cobranza / gestión de cobro */
.aq-money-card.deuda { background:#fff7e6; border:1px solid #f0d8a0; color:#8a6400; text-align:left; cursor:pointer; font:inherit; display:flex; flex-direction:column; gap:2px; }
.aq-money-card.deuda:hover { background:#fdeecb; }
.aq-money-card.deuda strong { color:#8a6400; }
.aq-money-sub { font-style:normal; font-size:11px; color:#a07a2a; font-weight:500; }
.aq-tr-click { cursor:pointer; }
.aq-tr-click:hover { background:var(--bg); }
.aq-pc { cursor:pointer; }
.aq-cob { border-bottom:1px solid var(--line); padding:12px 4px; }
.aq-cob:last-child { border-bottom:none; }
.aq-cob-head { display:flex; justify-content:space-between; align-items:flex-start; gap:10px; }
.aq-cob-main strong { display:block; color:var(--ink); }
.aq-cob-badges { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
.aq-cob-acts { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; align-items:center; }
.aq-cob-acts .aq-btn-sec { padding:7px 12px; font-size:13px; }
.aq-btn-sec.on { background:#e7f6ee; border-color:#9bd5b4; color:#1a7a45; }

/* Alerta de deuda en Nuevo pedido */
.aq-alerta-deuda { background:#fff7e6; border:1px solid #f0d8a0; border-radius:12px; padding:14px 16px; margin-bottom:14px; }
.aq-alerta-deuda strong { color:#8a6400; display:block; }
.aq-alerta-deuda p { margin:4px 0; color:var(--ink); }
.aq-alerta-deuda span { font-size:13px; color:#a07a2a; }
.aq-version-nueva { position:sticky; top:0; z-index:50; display:flex; justify-content:center; align-items:center; gap:12px; flex-wrap:wrap; background:#e8f4ff; border-bottom:1px solid #9cc4ee; color:#0c447c; font-size:14px; font-weight:600; padding:8px 14px; }
.aq-version-nueva .aq-btn-sec { margin:0; }
.aq-resumen-cli { margin-bottom:14px; }
.aq-resumen-cli.moroso { border-color:#f3b4ad; box-shadow:inset 4px 0 0 var(--bad); }
.aq-resumen-head { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px; }
.aq-resumen-head h2 { margin:0; }
.aq-resumen-tag { background:#fdecea; color:#b42318; border:1px solid #f3b4ad; font-size:12px; font-weight:700; padding:4px 10px; border-radius:999px; white-space:nowrap; }
.aq-resumen-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:10px; }
.aq-reparto-opc { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:10px; font-size:12px; color:var(--muted); }
.aq-resumen-tile { border:1px solid var(--line); border-radius:12px; padding:10px 12px; display:flex; flex-direction:column; gap:2px; min-width:0; position:relative; }
.aq-resumen-cara { position:absolute; top:50%; right:12px; transform:translateY(-50%); font-size:34px; line-height:1; }
.aq-resumen-tile:has(.aq-resumen-cara) { padding-right:56px; }
.aq-resumen-tile .aq-resumen-lbl { font-size:11px; font-weight:700; letter-spacing:.04em; text-transform:uppercase; color:var(--muted); }
.aq-resumen-tile strong { font-size:17px; color:var(--ink); }
.aq-resumen-tile em { font-style:normal; font-size:12px; color:var(--muted); overflow-wrap:anywhere; }
.aq-resumen-tile.ok { background:#f1faf5; border-color:#c4e8d3; }
.aq-resumen-tile.ok strong { color:#1a7a45; }
.aq-resumen-tile.warn { background:#fff8e8; border-color:#f0d8a0; }
.aq-resumen-tile.warn strong { color:#8a6400; }
.aq-resumen-tile.bad { background:#fdecea; border-color:#f3b4ad; }
.aq-resumen-tile.bad strong { color:#b42318; }
.aq-resumen-tile.info { background:#eaf3fd; border-color:#9cc4ee; }
.aq-resumen-tile.info strong { color:#0c5aa6; }
.aq-resumen-nota { margin:10px 0 0; font-size:13px; color:var(--muted); }
.aq-resumen-nota.bad { color:#b42318; font-weight:600; }
.aq-resumen-bid { margin-top:12px; border-top:1px dashed var(--line); padding-top:10px; }
.aq-resumen-bid-row { display:flex; justify-content:space-between; align-items:center; gap:10px; padding:4px 0; font-size:14px; }
.aq-resumen-bid-row em { font-style:normal; display:block; font-size:12px; color:var(--muted); }
.aq-resumen-bid-row strong { color:#0c5aa6; }
.aq-resumen-bid .aq-check-inline { margin-top:8px; }
.aq-export-cob { display:flex; align-items:center; gap:8px; flex-wrap:wrap; background:#f3f8fc; border:1px solid #cfe0f0; border-radius:10px; padding:8px 12px; margin:6px 0 10px; font-size:13px; font-weight:600; color:var(--navy); }
.aq-export-cob input { width:auto; }
.aq-export-cob .aq-btn-sec { margin:0; }
.aq-fecha-pago select { width:auto; }
.aq-fecha-pago { display:inline-flex; align-items:center; gap:6px; font-size:13px; flex-wrap:wrap; }
.aq-fecha-pago span { color:var(--muted); }
.aq-pago-grupal { margin:6px 0 10px; padding:12px; border:1.5px solid #1F6FB2; border-radius:10px; background:#F3F8FD; }
.aq-pago-grupal > strong { color:#1F6FB2; font-size:14px; }
.aq-pago-grupal-lista { display:flex; flex-direction:column; gap:4px; margin-top:8px; }
.aq-pago-grupal-item { display:flex; align-items:center; gap:8px; font-size:13px; padding:4px 6px; background:#fff; border-radius:6px; cursor:pointer; }
.aq-pago-grupal-item input { width:auto; margin:0; }
.aq-pago-grupal-item .aq-tr-monto { margin-left:auto; }
.aq-pago-grupal-total { display:flex; justify-content:space-between; align-items:center; margin-top:8px; font-size:13px; flex-wrap:wrap; gap:6px; }
.aq-pago-grupal-total strong { color:#1F6FB2; font-size:15px; }
@media (max-width: 720px) { .aq-resumen-grid { grid-template-columns:1fr; } }
.aq-alerta-bidon { background:#e6f1fb; border:1px solid #85b7eb; border-radius:12px; padding:14px 16px; margin-bottom:14px; }
.aq-alerta-bidon strong { color:#0c447c; display:block; }
.aq-alerta-bidon p { margin:4px 0; color:var(--ink); }
.aq-alerta-bidon span { font-size:13px; color:#185fa5; }

/* Popup detalle de entrega */
.aq-modal-ov { position:fixed; inset:0; background:rgba(15,23,42,.45); display:flex; align-items:center; justify-content:center; padding:18px; z-index:50; }
.aq-modal { background:#fff; border-radius:16px; max-width:560px; width:100%; max-height:86vh; overflow:auto; padding:18px 20px; box-shadow:0 18px 50px rgba(0,0,0,.25); }
.aq-modal-head { display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:14px; }
.aq-modal-head strong { display:block; font-size:17px; color:var(--navy); }
.aq-modal-cobro { margin-top:14px; background:#fff7e6; border:1px solid #f0d8a0; border-radius:12px; padding:12px 14px; }
.aq-modal-cobro > strong { color:#8a6400; }

/* Resumen de cobranzas */
.aq-cob-resumen { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:10px; margin:14px 0 8px; }
.aq-cob-rcard { background:var(--bg); border:1px solid var(--line); border-radius:12px; padding:12px 14px; display:flex; flex-direction:column; gap:2px; }
.aq-cob-rcard span { font-size:12px; color:var(--muted); }
.aq-cob-rcard strong { font-size:20px; color:var(--navy); }
.aq-cob-rcard em { font-style:normal; font-size:11px; color:var(--muted); }
.aq-cob-rcard.ok strong { color:#1a7a45; }
.aq-cob-rcard.pend strong { color:#8a6400; }
.aq-cob-rcard.venc { background:#fdecea; border-color:#f3b4ad; }
.aq-btn-incob { border-color:#f3b4ad !important; color:var(--bad) !important; }
.aq-cob-rcard.venc strong, .aq-cob-rcard.venc span { color:var(--bad); }

/* Grupos por cliente en cobranzas */
.aq-cob-grupo { border:1px solid var(--line); border-radius:12px; margin-bottom:10px; overflow:hidden; }
.aq-cob-grow { display:grid; grid-template-columns:1fr auto auto auto; gap:10px; align-items:center; padding:12px 14px; cursor:pointer; background:#fff; }
.aq-cob-grow:hover { background:var(--bg); }
.aq-cob-grow .aq-tr-monto { font-size:16px; color:var(--bad); }
.aq-cob-orders { background:var(--bg); padding:4px 12px 8px; }
.aq-cob-orders .aq-cob { border-bottom:1px solid var(--line); }
.aq-cob-orders .aq-cob:last-child { border-bottom:none; }

.aq-kpi-venc { border-color:#f3b4ad !important; background:#fdecea; }
.aq-kpi-venc strong { color:var(--bad); }
/* Segunda fila de tarjetas (operaciones de caja) */
.aq-kpis-2 { grid-template-columns:repeat(2,1fr); margin-top:10px; }
.aq-kpi-sub { display:block; font-size:11px; color:var(--muted); margin-top:6px; font-style:normal; }
.aq-kpi-cash { display:flex; flex-direction:column; align-items:flex-start; }
.aq-kpi-cash strong { color:var(--navy); }
.aq-kpi-cash.neg strong { color:var(--bad); }
.aq-kpi-prov { display:flex; flex-direction:column; align-items:flex-start; }
.aq-kpi-prov.on-warn { border-color:#f0d8a0; background:#fff7e6; }
.aq-kpi-prov.on-warn strong { color:#8a6400; }
/* Desglose dentro de los pop-ups */
.aq-desglose { border:1px solid var(--line); border-radius:12px; overflow:hidden; }
.aq-desglose-row { display:flex; justify-content:space-between; align-items:center; padding:10px 14px; border-bottom:1px solid var(--line); font-size:14px; }
.aq-desglose-row:last-child { border-bottom:none; }
.aq-desglose-row span { color:var(--ink); }
.aq-desglose-row strong { font-family:'Fraunces',serif; }
.aq-desglose-row strong.pos { color:var(--navy); }
.aq-desglose-row strong.neg { color:var(--bad); }
.aq-desglose-row.total { background:#f0f7ff; }
.aq-desglose-row.total strong { color:var(--navy); font-size:18px; }
.aq-desglose-row.ref { background:#f8fafc; }
.aq-desglose-row.ref span, .aq-desglose-row.ref strong { color:var(--muted); }
.aq-det-line { display:flex; justify-content:space-between; gap:10px; font-size:13px; padding:5px 0; border-bottom:1px dashed var(--line); }
.aq-det-line:last-child { border-bottom:none; }
.aq-det-line span:first-child { color:var(--ink); }
.aq-det-line span:last-child { font-variant-numeric:tabular-nums; color:var(--navy); }
/* Chofer asignado dentro de una línea de detalle */
.aq-det-chofer { display:block; font-size:11px; font-style:normal; color:var(--muted); margin-top:1px; }
.aq-det-chofer::before { content:"👤 "; }
/* Agrupación por proveedor (cabecera + facturas) */
.aq-prov-grupo { padding:4px 0; border-bottom:1px dashed var(--line); }
.aq-prov-grupo:last-child { border-bottom:none; }
.aq-prov-cab { border-bottom:none; font-weight:600; }
.aq-prov-cab span:last-child { font-weight:700; }
.aq-prov-fact { border-bottom:none; padding:2px 0 2px 12px; opacity:.85; }
.aq-prov-fact span:first-child { font-size:12px; }
/* Tarjetas de Pagos a proveedor agrupadas por proveedor */
.aq-prov-tarjeta { border:1px solid var(--line); border-radius:12px; padding:14px 16px; margin-bottom:10px; }
.aq-prov-acum { margin-top:18px; padding-top:12px; border-top:1px dashed var(--line); }
.aq-precios-prov { display:flex; flex-direction:column; gap:4px; overflow-x:auto; }
.aq-precios-row { display:grid; grid-template-columns: minmax(150px,1.6fr) repeat(4, minmax(90px,1fr)) minmax(110px,1fr) minmax(140px,auto); gap:8px; align-items:center;
  padding:6px 8px; border-radius:8px; font-size:13px; }
.aq-precios-row:nth-child(even) { background:#f6f9fc; }
.aq-precios-row.head { font-size:11px; text-transform:uppercase; letter-spacing:.05em; color:var(--muted); font-weight:600; background:none; }
.aq-precios-row input { width:100%; padding:6px 8px; font-size:13px; }
.aq-prov-tarjeta-head { display:flex; align-items:center; gap:14px; flex-wrap:wrap; cursor:pointer; }
.aq-prov-tarjeta-head strong { display:block; color:var(--navy); font-size:15px; }
.aq-prov-tarjeta-info { flex:1; min-width:160px; }
.aq-prov-dona { position:relative; width:52px; height:52px; flex:0 0 auto; }
.aq-prov-dona-pct { position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
  font-size:11px; font-weight:700; color:var(--ink); }
.aq-prov-tarjeta-nums { display:flex; align-items:center; gap:12px; font-weight:700; font-variant-numeric:tabular-nums; white-space:nowrap; }
.aq-prov-num.pos { color:var(--ok); }
.aq-prov-num.neg { color:var(--bad); }
.aq-prov-detalle { margin-top:14px; padding-top:12px; border-top:1px dashed var(--line); cursor:default; }
/* Subtotal a rendir por chofer */
.aq-chofer-box { padding:6px 0; border-bottom:1px dashed var(--line); }
/* Agrupación por cliente (Facturas por emitir / Bidones pendientes) */
.aq-fact-grupo { border-bottom:1px solid var(--line); padding:6px 0; }
.aq-fact-grupo:last-child { border-bottom:none; }
.aq-fact-head { cursor:pointer; align-items:center; flex-wrap:wrap; }
.aq-fact-detalle { padding:6px 0 10px 12px; }
.aq-fact-acciones { display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-top:10px; }
.aq-fact-acciones input[type="text"] { font-size:13px; padding:7px 10px; }
.aq-fact-acciones input[type="file"] { font-size:12px; max-width:180px; }
.aq-fact-modo { display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:8px; }
.aq-fact-ind { margin:4px 0 10px 12px; padding-left:8px; border-left:2px solid #cfe3f3; }
.aq-check-inline { display:flex; align-items:center; gap:8px; font-size:13px; color:var(--ink); margin-top:10px; cursor:pointer; }
.aq-check-inline input { width:auto; margin:0; }
.aq-chofer-box:last-child { border-bottom:none; }
.aq-chofer-cab { border-bottom:none; font-weight:600; }
.aq-chofer-cab span:last-child { font-family:'Fraunces',serif; font-size:16px; color:var(--navy); }
.aq-chofer-cab span:last-child.neg { color:var(--bad); }
.aq-chofer-detalle { font-size:11px; color:var(--muted); margin-top:2px; }

/* Semáforo de pago del cliente */
.aq-semaforo { display:inline-flex; align-items:center; gap:8px; font-size:13px; font-weight:600; padding:7px 12px; border-radius:10px; margin-bottom:12px; border:1px solid; }
.aq-semaforo .aq-sem-dot { width:11px; height:11px; border-radius:50%; flex:none; }
.aq-semaforo.verde { background:#e7f6ee; border-color:#9bd5b4; color:#1a7a45; }
.aq-semaforo.verde .aq-sem-dot { background:#1a9a52; }
.aq-semaforo.amarillo { background:#fff7e6; border-color:#f0d8a0; color:#8a6400; }
.aq-semaforo.amarillo .aq-sem-dot { background:#e0a400; }
.aq-semaforo.rojo { background:#fdecea; border-color:#f3b4ad; color:#b42318; }
.aq-semaforo.rojo .aq-sem-dot { background:#d92d20; }

.aq-hist-pago { margin-top:8px; background:#e7f6ee; border:1px solid #9bd5b4; border-radius:10px; padding:8px 12px; font-size:13px; color:#1a5a36; }
.aq-hist-pago strong { display:block; color:#1a7a45; margin-bottom:3px; font-size:12px; text-transform:uppercase; letter-spacing:.06em; }
.aq-hist-pago > div { margin:2px 0; }

.aq-contactos { background:#f3f8fc; border:1px solid var(--line); border-radius:12px; padding:12px 14px; margin-bottom:14px; }
.aq-contactos > strong { display:block; color:var(--navy); font-size:13px; margin-bottom:8px; }
.aq-contactos ul { list-style:none; margin:0 0 6px; padding:0; }
.aq-contactos li { padding:6px 0; border-bottom:1px solid var(--line); }
.aq-contactos li:last-child { border-bottom:none; }
.aq-cont-nom { display:block; font-weight:600; color:var(--ink); }
.aq-cont-sub { display:block; font-size:12px; color:var(--muted); }

.aq-money-card.proveedor { background:#eef6ff; border:1px solid #b3d4f5; color:#1a4a8a; }
.aq-money-card.proveedor strong { color:#1a4a8a; }
.aq-money-card.rendicion { background:#fff7e6; border:1px solid #f0d8a0; color:#8a6400; }
.aq-money-card.rendicion strong { color:#8a6400; }
.aq-money-card.efectivo { background:#e7f6ee; border:1px solid #9bd5b4; color:#1a5a36; }
.aq-money-card.efectivo strong { color:#1a7a45; }

/* Gráfico de meta (bullet chart) */
.aq-meta-card { }
.aq-meta-head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:14px; flex-wrap:wrap; }
.aq-meta-head h2 { margin:0; }
.aq-meta-badge { padding:6px 14px; border-radius:20px; font-size:13px; font-weight:700; white-space:nowrap; }
.aq-meta-row { display:grid; grid-template-columns:auto 1fr auto 1fr auto 1fr; gap:4px 10px; align-items:baseline; margin-bottom:14px; }
.aq-meta-label { font-size:12px; color:var(--muted); }
.aq-meta-val { font-size:16px; font-weight:700; color:var(--navy); }
.aq-bullet { margin-bottom:4px; }
.aq-bullet-track { position:relative; height:22px; background:#eef0f5; border-radius:11px; overflow:hidden; }
.aq-bullet-fill { position:absolute; left:0; top:0; height:100%; border-radius:11px; transition:width .6s cubic-bezier(.4,0,.2,1); }
.aq-bullet-goal { position:absolute; right:0; top:0; width:3px; height:100%; background:var(--navy); opacity:.7; }
.aq-bullet-labels { position:relative; display:flex; justify-content:space-between; font-size:11px; color:var(--muted); margin-top:3px; }

.aq-dom-edit { background:#f0f7ff; border:1px solid #bdd7f5; border-radius:10px; padding:12px 14px; margin-bottom:10px; }
.aq-dom-edit .aq-grid { grid-template-columns:1fr 1fr; }
.aq-dom-edit input { font-size:13px; }

.aq-modal-edit { margin-top:14px; background:#f8fafc; border:1px solid var(--line); border-radius:12px; padding:14px 16px; }
.aq-modal-edit > strong { color:var(--navy); display:block; margin-bottom:2px; }
.aq-modal-edit .aq-grid { grid-template-columns:1fr 1fr; }
.aq-modal-edit input, .aq-modal-edit select { font-size:13px; }

.aq-items-edit-row { display:flex; align-items:center; gap:6px; padding:5px 0; border-bottom:1px solid var(--line); }
.aq-items-edit-row:last-of-type { border-bottom:none; }
.aq-items-edit-row input { padding:6px 8px; border:1px solid var(--line); border-radius:7px; font-family:inherit; font-size:13px; background:var(--white); color:var(--ink); }
.aq-items-edit-row input:focus { outline:none; border-color:var(--cyan); }

/* Badge de alerta en botones de navegación (facturas / bidones pendientes) */
.aq-nav button { position:relative; }
.aq-nav-alert { display:inline-block; margin-left:6px; background:var(--bad); color:#fff; font-size:10px; font-weight:700;
  padding:1px 6px; border-radius:20px; vertical-align:2px; }
.aq-nav button.on .aq-nav-alert { background:var(--bad); color:#fff; }

/* Tarjetas de alerta de gestión en el dashboard de Inicio (motivan a resolver pendientes) */
.aq-gestion-alerts { display:grid; grid-template-columns:repeat(auto-fit, minmax(220px,1fr)); gap:10px; margin-top:10px; }
.aq-alert-card { border-radius:14px; padding:16px 18px; text-align:left; cursor:pointer; font:inherit; display:flex;
  flex-direction:column; gap:2px; border:1px solid; transition:transform .15s ease; }
.aq-alert-card:hover { transform:translateY(-1px); }
.aq-alert-card span { display:block; font-size:12px; margin-bottom:2px; font-weight:600; }
.aq-alert-card strong { font-family:'Fraunces',serif; font-size:28px; line-height:1; }
.aq-alert-card.bad { background:#fdecea; border-color:#f3b4ad; color:var(--bad); }
.aq-alert-card.bad strong { color:var(--bad); }
.aq-alert-card.warn { background:#fff7e6; border-color:#f0d8a0; color:#8a6400; }
.aq-alert-card.warn strong { color:#8a6400; }

@media (prefers-reduced-motion: reduce) { * { animation:none !important; transition:none !important; } }

/* ── Ajustes generales de mobile (evitan overflow horizontal y filas apretadas) ── */
html, body { overflow-x:hidden; }
@media (max-width:600px) {
  .aq-main { padding:14px 12px 50px; gap:10px; }
  .aq-card { padding:13px 14px; }
  .aq-det-line { flex-wrap:wrap; }
  .aq-row-head, .aq-modal-head { flex-wrap:wrap; }
  .aq-cob-resumen { grid-template-columns:repeat(2,1fr); }
  input, select, textarea { font-size:16px; } /* evita el zoom automático de iOS al enfocar */
}
/* ── Pedidos SumUp ── */
.aq-sumup-card { border:1px solid var(--line); border-left:4px solid #0EA5E9; border-radius:12px; padding:14px; margin:12px 0; background:#fff; }
.aq-sumup-head { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
.aq-sumup-grid { display:grid; grid-template-columns:1fr 1fr; gap:14px; font-size:14px; }
.aq-sumup-lbl { font-size:11px; font-weight:700; letter-spacing:.5px; text-transform:uppercase; color:var(--muted); margin-bottom:4px; }
.aq-sumup-item { display:grid; grid-template-columns:minmax(160px,1fr) 70px 90px 90px 28px; gap:6px; align-items:center; margin-bottom:6px; }
.aq-sumup-sub { text-align:right; font-weight:600; font-size:13px; }
.aq-sumup-total { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:14px; margin-top:4px; }
.aq-sumup-res { display:block; width:100%; text-align:left; background:#f7f9fc; border:1px solid var(--line); border-radius:8px; padding:6px 9px; margin-top:4px; font:inherit; font-size:13px; cursor:pointer; }
.aq-sumup-res:hover { background:#eef4fb; }
.aq-sumup-mail { margin-top:6px; background:#eef6ff; border:1px solid #bfdbfe; color:#1e3a8a; border-radius:8px; padding:6px 9px; font-size:13px; }
.aq-sumup-ok { background:#e8f5ee; color:var(--ok); border-radius:8px; padding:9px 12px; font-size:14px; font-weight:600; }
.aq-seg { display:inline-flex; border:1px solid var(--line); border-radius:8px; overflow:hidden; }
.aq-seg button { background:#fff; border:none; border-right:1px solid var(--line); font:inherit; font-size:13px; font-weight:600; padding:6px 12px; cursor:pointer; color:var(--ink); }
.aq-seg button:last-child { border-right:none; }
.aq-seg button.on { background:#0EA5E9; color:#fff; }
.aq-link-btn { background:none; border:none; color:var(--blue); font:inherit; font-size:13px; cursor:pointer; padding:4px 0; text-decoration:underline; }
.aq-btn.aq-btn-auto { width:auto; margin-top:0; padding-left:20px; padding-right:20px; font-size:14px; }
@media (max-width: 640px) {
  .aq-sumup-grid { grid-template-columns:1fr; }
  .aq-sumup-item { grid-template-columns:1fr 60px 80px; }
  .aq-sumup-item .aq-sumup-sub { grid-column:1 / 3; text-align:left; }
}
`;

/* Desglose del efectivo: sólo los movimientos del mes consultado (por defecto el mes en curso),
   por persona, partiendo del saldo que se arrastra del mes anterior. */
function DesgloseEfectivoMes({ ef, CLP }) {
  const mes = ef.mesKey || new Date().toISOString().slice(0, 7);
  const delMes = (lista, n) => (lista || []).filter((x) => x.mes === mes && (x.resp || RESPONSABLE_EFECTIVO) === n)
    .sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")));
  const fechaCorta = (f) => (f ? f.slice(8, 10) + "-" + f.slice(5, 7) : "");
  const Lista = ({ titulo, items, texto }) => items.length === 0 ? null : (
    <div className="aq-modal-edit">
      <strong>{titulo}</strong>
      {items.map((x, i) => (
        <div className="aq-det-line" key={titulo + i}>
          <span>{fechaCorta(x.fecha)} · {texto(x)}{x.chofer && x.chofer !== x.resp ? <em className="aq-det-chofer">{x.chofer}</em> : null}</span>
          <span>{CLP(x.monto)}</span>
        </div>
      ))}
    </div>
  );
  return (
    <>
      {RESPONSABLES_CAJA.map((n) => {
        const fila = (ef.porMesPersona?.[n] || []).find((m) => m.mes === mes);
        const previas = (ef.porMesPersona?.[n] || []).filter((m) => m.mes < mes);
        const inicial = fila ? fila.inicial : (previas.length ? previas[previas.length - 1].final : 0);
        const r = fila || { recaudacion: 0, comprasNoRend: 0, compraProvPagado: 0, rendicion: 0 };
        const final = inicial + r.recaudacion - r.comprasNoRend - r.compraProvPagado - r.rendicion;
        const rec = delMes(ef.recaudaciones, n), com = delMes(ef.compras, n);
        const prov = delMes(ef.compraProvPagadoDet, n), ren = delMes(ef.rendiciones, n);
        return (
          <div className="aq-chofer-box" key={n} style={{ marginBottom: 14 }}>
            <div className="aq-det-line aq-chofer-cab">
              <span>👤 {n} · {etiquetaMes(mes)}</span>
              <span className={final < 0 ? "neg" : ""}>{CLP(final)}</span>
            </div>
            <div className="aq-desglose">
              <div className="aq-desglose-row"><span>Saldo que viene del mes anterior</span><strong>{CLP(inicial)}</strong></div>
              <div className="aq-desglose-row"><span>(+) Recaudado en efectivo</span><strong className="pos">+{CLP(r.recaudacion)}</strong></div>
              <div className="aq-desglose-row"><span>(−) Compras pagadas en ruta</span><strong className="neg">−{CLP(r.comprasNoRend)}</strong></div>
              <div className="aq-desglose-row"><span>(−) Compra proveedor pagada</span><strong className="neg">−{CLP(r.compraProvPagado)}</strong></div>
              <div className="aq-desglose-row"><span>(−) Rendición entregada</span><strong className="neg">−{CLP(r.rendicion)}</strong></div>
              <div className="aq-desglose-row total"><span>= Efectivo en poder</span><strong>{CLP(final)}</strong></div>
            </div>
            {Math.round(final) < 0 && <p className="aq-efch-neg" style={{ margin: "6px 0 0" }}>Saldo negativo: {n.split(" ")[0]} gastó {CLP(-final)} más de lo que tenía en efectivo de Aquatrisq. Esa diferencia la puso de su bolsillo y Aquatrisq se la debe.</p>}
            {rec.length + com.length + prov.length + ren.length === 0 && <p className="aq-muted" style={{ margin: "6px 0 0" }}>Sin movimientos en efectivo este mes.</p>}
            <Lista titulo="Recaudación de efectivo" items={rec} texto={(x) => "Guía " + x.guide} />
            <Lista titulo="Compras pagadas en ruta" items={com} texto={(x) => x.tipo + (x.guide ? " · " + x.guide : "")} />
            <Lista titulo="Compra proveedor pagada" items={prov} texto={(x) => x.proveedor + (x.guide ? " · " + x.guide : "")} />
            <Lista titulo="Rendiciones de efectivo" items={ren} texto={(x) => "Guía " + x.guide} />
          </div>
        );
      })}
    </>
  );
}

/* Efectivo en poder de los choferes (saldo a la fecha): recaudado en efectivo − compras
   pagadas en ruta − compras a proveedor pagadas − rendiciones entregadas. Se muestra por
   persona (Italo y César, por separado desde el 14-dic-2026), sin total combinado. */
function EfectivoChoferes({ caja, cargando, onActualizar, onDetalle, CLP }) {
  const ef = caja?.efectivo;
  const personas = RESPONSABLES_CAJA.map((n) => (ef?.choferes || []).find((c) => c.chofer === n) || { chofer: n, recaudacion: 0, comprasNoRend: 0, compraProvPagado: 0, rendicion: 0, aRendir: 0 });
  const [sel, setSel] = useState(RESPONSABLE_EFECTIVO);
  const meses = [...(ef?.porMesPersona?.[sel] || [])].reverse().slice(0, 6);
  const nombreCorto = (n) => n.split(" ")[0];
  return (
    <div className="aq-efch">
      <div className="aq-efch-cab">
        <div>
          <span className="aq-efch-tit">💵 Efectivo en poder de los choferes</span>
          <span className="aq-efch-sub">Saldo a la fecha por persona · recaudado en efectivo − compras pagadas en ruta − rendiciones · el saldo de cada mes pasa al siguiente</span>
        </div>
        <div className="aq-efch-btns">
          <button className="aq-btn-sec" onClick={onActualizar} disabled={cargando}>{cargando ? "Calculando…" : "↻ Actualizar"}</button>
          {ef && <button className="aq-btn-sec" onClick={onDetalle}>Ver desglose</button>}
        </div>
      </div>
      {!ef && <p className="aq-muted" style={{ margin: "8px 0 0" }}>{cargando ? "Calculando efectivo…" : "Sin datos de caja."}</p>}
      {ef && (
        <div className="aq-efch-grid">
          {personas.map((c) => (
            <button type="button" className={"aq-efch-p" + (sel === c.chofer ? " sel" : "")} key={c.chofer} onClick={() => setSel(c.chofer)}>
              <span>👤 {c.chofer}</span>
              <strong className={c.aRendir < 0 ? "neg" : ""}>{CLP(c.aRendir)}</strong>
              {(() => {
                const mm = (ef.porMesPersona?.[c.chofer] || []).find((x) => x.mes === ef.mesKey) || { recaudacion: 0, comprasNoRend: 0, compraProvPagado: 0, rendicion: 0 };
                return <>
                  <em>En {etiquetaMes(ef.mesKey).split(" ")[0].toLowerCase()}: recaudó {CLP(mm.recaudacion)} · gastó {CLP(mm.comprasNoRend + mm.compraProvPagado)} · rindió {CLP(mm.rendicion)}</em>
                  {Math.round(c.aRendir) < 0 && <em className="aq-efch-neg">Gastó {CLP(-c.aRendir)} más de lo que tenía en efectivo: lo puso de su bolsillo y Aquatrisq se lo debe.</em>}
                </>;
              })()}
            </button>
          ))}
        </div>
      )}
      {ef && (
        <div className="aq-efch-mes">
          <p className="aq-efch-mes-tit">Caja mensual de {nombreCorto(sel)}</p>
          {meses.length === 0 ? <p className="aq-muted" style={{ margin: "4px 0 0" }}>Sin movimientos en efectivo.</p> : (
          <table>
            <thead>
              <tr><th>Mes</th><th>Saldo inicial</th><th>Recaudado</th><th>Compras</th><th>Prov. pagado</th><th>Rendido</th><th>Saldo final</th></tr>
            </thead>
            <tbody>
              {meses.map((m) => (
                <tr key={m.mes}>
                  <td>{etiquetaMes(m.mes)}</td>
                  <td>{CLP(m.inicial)}</td>
                  <td className="pos">+{CLP(m.recaudacion)}</td>
                  <td className="neg">−{CLP(m.comprasNoRend)}</td>
                  <td className="neg">−{CLP(m.compraProvPagado)}</td>
                  <td className="neg">−{CLP(m.rendicion)}</td>
                  <td><strong className={m.final < 0 ? "neg" : ""}>{CLP(m.final)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
          )}
        </div>
      )}
    </div>
  );
}


