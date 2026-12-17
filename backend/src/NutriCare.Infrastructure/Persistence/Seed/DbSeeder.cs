using Microsoft.EntityFrameworkCore;
using NutriCare.Application.Common;
using NutriCare.Domain.Entities;
using NutriCare.Domain.Enums;
using static NutriCare.Domain.Enums.MealSlot;

namespace NutriCare.Infrastructure.Persistence.Seed;

/// <summary>
/// Demo data covering every case of the workflow (new patients, NPO, parenteral, enteral, oral Free / Payable / Subsidized,
/// declined category, frozen charts, partial / not-consumed meals, past admissions ...). Dates are relative to "today",
/// so the screens always look current. Runs once, only when the database has no users.
/// </summary>
public static class DbSeeder
{
    // ── meal shorthands ───────────────────────────────────────────────
    private record M(MealStage Stage, ConsumptionResponse R = ConsumptionResponse.None, string? Reason = null);
    private static readonly M Full = new(MealStage.Received, ConsumptionResponse.Fully);
    private static M Part(string why) => new(MealStage.Received, ConsumptionResponse.Partially, why);
    private static M NotC(string why) => new(MealStage.Received, ConsumptionResponse.NotConsumed, why);
    private static readonly M Recv = new(MealStage.Received);      // received by nurse, report pending
    private static readonly M Deliv = new(MealStage.Delivered);    // delivered to ward, nurse yet to receive
    private static readonly M Disp = new(MealStage.Dispatched);    // dispatched by kitchen, transport yet to deliver
    private static readonly M Prep = new(MealStage.Prepared);      // prepared, not dispatched
    private static readonly M Pend = new(MealStage.Pending);       // kitchen yet to prepare

    private static readonly MealSlot[] S3 = { Breakfast, Lunch, Dinner };
    private static readonly MealSlot[] S4 = { Breakfast, Lunch, EveningSnack, Dinner };
    private static readonly MealSlot[] S4B = { Breakfast, MidMorning, Lunch, Dinner };
    private static readonly MealSlot[] S5 = { Breakfast, MidMorning, Lunch, EveningSnack, Dinner };
    private static readonly MealSlot[] S7 = { EarlyMorning, Breakfast, MidMorning, Lunch, EveningSnack, Dinner, Bedtime };
    private static readonly MealSlot[] SPN = { EarlyMorning, Lunch, Bedtime };

    private static Dictionary<MealSlot, M> AllDay(MealSlot[] slots, M m) => slots.ToDictionary(s => s, _ => m);
    private static Dictionary<MealSlot, M> D(params (MealSlot, M)[] x) => x.ToDictionary(t => t.Item1, t => t.Item2);

    private record OrderSeed(string Key, PatientType PatientType, FeedingMode Mode, CostCategory? Div, string? Diet, string? Sub, int Days, int Day,
        bool Chart, ConfirmationStatus Conf, bool Frozen, bool Ack, MealSlot[] Slots, Dictionary<int, Dictionary<MealSlot, M>>? Meals = null,
        bool RepeatAllDays = false, Dictionary<int, Dictionary<MealSlot, string[]>>? DayMenus = null, bool DraftSaved = false);

    // ── food catalogue: name -> unit, qty, kcal, price ───────────────
    /// <summary>Sample nutritional assessment for seeded charts (same shape the Dietitian form saves).</summary>
    private static string Assessment(Patient p, bool npo, string? npoReason)
    {
        var height = 150 + (p.Age * 7 % 30);
        var weight = 48 + (p.Age * 3 % 32);
        var bmi = weight / Math.Pow(height / 100.0, 2);
        var cat = bmi < 18.5 ? "Underweight" : bmi < 25 ? "Normal" : bmi < 30 ? "Overweight" : "Obese";
        var ibw = height - (p.Sex == "F" ? 105 : 100);
        var drugAllergy = p.Uhid switch
        {
            "UHID-20241" => "Penicillin",
            "UHID-20242" => "Sulfa drugs",
            "UHID-20243" => "Ibuprofen (NSAIDs)",
            "UHID-20245" => "Cephalosporins",
            "UHID-20248" => "Aspirin",
            _ => ""
        };
        return System.Text.Json.JsonSerializer.Serialize(new
        {
            height = height.ToString(), weight = weight.ToString(),
            bmiText = $"{bmi:0.0} kg/m² · {cat}", ibwText = $"{ibw:0.0} kg",
            diagnosis = p.Condition, history = new[] { "Hypertension" }, historyRemarks = "", onMedication = "As per treating doctor",
            giSymptoms = npo ? new[] { "Nausea" } : Array.Empty<string>(), functional = "Suboptimal — some reduced activity", functionalNotes = "",
            foodPref = "Vegetarian", allergy = "None known", drugAllergy, appetite = npo ? "Poor" : "Normal", appetiteChange = "",
            fluidRestriction = "No", fluidLimit = "", npoRemarks = npo ? $"NPO — {npoReason}. Re-introduce clear liquids only on the doctor's advice." : "",
            notes = "Review intake daily and report poor consumption to the dietitian.", sigName = "Kavya Reddy", chartDate = DateTime.UtcNow.AddHours(5.5).ToString("yyyy-MM-dd")
        }, new System.Text.Json.JsonSerializerOptions { PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase });
    }

    private record SubItemSeed(string ItemName, decimal Quantity, string Unit);
    private record FoodSeed(string Name, CostCategory CostCategory, decimal Price, int Kcal, string[] DietTypes, SubItemSeed[] Items, bool Active = true);
    private static SubItemSeed SI(string n, decimal q, string u) => new(n, q, u);

    private static readonly FoodSeed[] Foods =
    {
        // Free of cost foods
        new("Idli + Sambar", CostCategory.Free, 0m, 210, new[] { "Soft Diet", "Normal Adult Diet", "DM Diet", "SR Diet" }, new[] { SI("Idli", 2, "pcs"), SI("Sambar", 150, "ml") }),
        new("Soft rice + Dal khichdi", CostCategory.Free, 0m, 320, new[] { "Soft Diet", "Pureed Diet", "SR Diet" }, new[] { SI("Soft rice", 150, "g"), SI("Dal khichdi", 100, "g") }),
        new("Banana", CostCategory.Free, 0m, 90, new[] { "Soft Diet", "Normal Adult Diet", "Cardiac Diet", "Pureed Diet" }, new[] { SI("Banana", 1, "pcs") }),
        new("Buttermilk", CostCategory.Free, 0m, 40, new[] { "Soft Diet", "Normal Adult Diet", "Full Liquid Diet", "DM Diet" }, new[] { SI("Buttermilk", 200, "ml") }),
        new("Soft chapati + Mashed vegetables", CostCategory.Free, 0m, 210, new[] { "Soft Diet", "DM Diet", "SR Diet" }, new[] { SI("Soft chapati", 2, "pcs"), SI("Mashed vegetables", 100, "g") }),

        // Payable Soft Diet
        new("Idli + Sambar", CostCategory.Payable, 20m, 210, new[] { "Soft Diet", "Normal Adult Diet", "DM Diet" }, new[] { SI("Idli", 2, "pcs"), SI("Sambar", 100, "ml") }),
        new("Boiled egg", CostCategory.Payable, 12m, 78, new[] { "Soft Diet", "Low Residue Diet", "High Protein Diet", "Normal Adult Diet" }, new[] { SI("Boiled egg", 1, "pcs") }),
        new("Soft rice + Dal khichdi", CostCategory.Payable, 25m, 320, new[] { "Soft Diet", "Pureed Diet", "SR Diet" }, new[] { SI("Soft rice", 150, "g"), SI("Dal khichdi", 100, "g") }),
        new("Buttermilk", CostCategory.Payable, 10m, 40, new[] { "Soft Diet", "Normal Adult Diet", "Full Liquid Diet" }, new[] { SI("Buttermilk", 200, "ml") }),

        // Subsidized Cardiac Diet (and Subsidized Idli + Chutney)
        new("Low-salt oats porridge", CostCategory.Subsidized, 12m, 150, new[] { "Cardiac Diet", "Renal Diet", "DM Diet" }, new[] { SI("Low-salt oats porridge", 200, "g") }),
        new("Coconut water", CostCategory.Subsidized, 10m, 45, new[] { "Cardiac Diet", "Clear Liquid", "Liquid Diet", "Full Liquid Diet" }, new[] { SI("Coconut water", 200, "ml") }),
        new("Brown rice + Low-salt dal", CostCategory.Subsidized, 18m, 275, new[] { "Cardiac Diet", "Renal Diet", "DM Diet" }, new[] { SI("Brown rice", 150, "g"), SI("Low-salt dal", 100, "g") }),
        new("Fresh fruit bowl", CostCategory.Subsidized, 15m, 85, new[] { "Cardiac Diet", "Normal Adult Diet", "High Protein Diet" }, new[] { SI("Fresh fruit bowl", 150, "g") }),
        new("Whole wheat chapati + Low-salt vegetable curry", CostCategory.Subsidized, 16m, 230, new[] { "Cardiac Diet", "DM Diet", "Normal Adult Diet" }, new[] { SI("Whole wheat chapati", 2, "pcs"), SI("Low-salt vegetable curry", 100, "g") }),

        // Payable Cardiac Diet (past admissions)
        new("Low-salt oats porridge + Fresh fruit bowl", CostCategory.Payable, 35m, 235, new[] { "Cardiac Diet", "Renal Diet", "DM Diet" }, new[] { SI("Low-salt oats porridge", 200, "g"), SI("Fresh fruit bowl", 100, "g") }),
        new("Whole wheat chapati + Steamed vegetables", CostCategory.Payable, 28m, 205, new[] { "Cardiac Diet", "DM Diet", "Normal Adult Diet" }, new[] { SI("Whole wheat chapati", 2, "pcs"), SI("Steamed vegetables", 100, "g") }),

        // Subsidized Idli combo + Payable Normal Adult Diet
        new("Idli + Chutney", CostCategory.Subsidized, 12m, 160, new[] { "Normal Adult Diet", "Soft Diet" }, new[] { SI("Idli", 2, "pcs"), SI("Chutney", 30, "g") }),
        new("Dosa + Chutney", CostCategory.Payable, 25m, 260, new[] { "Normal Adult Diet", "DM Diet" }, new[] { SI("Dosa", 2, "pcs"), SI("Chutney", 30, "g") }),
        new("Fruit bowl", CostCategory.Payable, 22m, 85, new[] { "Normal Adult Diet", "High Protein Diet", "Cardiac Diet" }, new[] { SI("Fruit bowl", 150, "g") }),
        new("Rice + Dal + Vegetable curry", CostCategory.Payable, 35m, 400, new[] { "Normal Adult Diet", "High Protein Diet" }, new[] { SI("Rice", 150, "g"), SI("Dal", 100, "g"), SI("Vegetable curry", 100, "g") }),
        new("Tea + Biscuits", CostCategory.Payable, 15m, 130, new[] { "Normal Adult Diet" }, new[] { SI("Tea", 150, "ml"), SI("Biscuits", 3, "pcs") }),
        new("Chapati + Dal", CostCategory.Payable, 24m, 260, new[] { "Normal Adult Diet", "High Protein Diet", "DM Diet" }, new[] { SI("Chapati", 2, "pcs"), SI("Dal", 100, "g") }),

        // Payable-only Low Residue Diet
        new("White bread toast + Boiled egg", CostCategory.Payable, 24m, 218, new[] { "Low Residue Diet", "Normal Adult Diet" }, new[] { SI("White bread toast", 2, "pcs"), SI("Boiled egg", 1, "pcs") }),
        new("Strained fruit juice", CostCategory.Payable, 20m, 70, new[] { "Low Residue Diet", "Clear Liquid", "Liquid Diet", "Full Liquid Diet" }, new[] { SI("Strained fruit juice", 150, "ml") }),
        new("White rice + Boiled skinless chicken", CostCategory.Payable, 55m, 325, new[] { "Low Residue Diet", "High Protein Diet" }, new[] { SI("White rice", 150, "g"), SI("Boiled skinless chicken", 80, "g") }),
        new("Plain biscuits", CostCategory.Payable, 10m, 85, new[] { "Low Residue Diet", "Normal Adult Diet" }, new[] { SI("Plain biscuits", 3, "pcs") }),
        new("Suji upma + Steamed fish", CostCategory.Payable, 60m, 300, new[] { "Low Residue Diet", "High Protein Diet" }, new[] { SI("Suji upma", 150, "g"), SI("Steamed fish", 80, "g") }),

        // Subsidized-only High Protein Diet
        new("Egg white omelette + Whole wheat toast", CostCategory.Subsidized, 18m, 190, new[] { "High Protein Diet", "Cardiac Diet" }, new[] { SI("Egg white omelette", 1, "pcs"), SI("Whole wheat toast", 2, "pcs") }),
        new("Rice + Dal + Grilled chicken", CostCategory.Subsidized, 40m, 480, new[] { "High Protein Diet" }, new[] { SI("Rice", 150, "g"), SI("Dal", 100, "g"), SI("Grilled chicken", 100, "g") }),
        new("Sprouts chaat", CostCategory.Subsidized, 12m, 120, new[] { "High Protein Diet", "DM Diet" }, new[] { SI("Sprouts chaat", 100, "g") }),
        new("Chapati + Paneer curry", CostCategory.Subsidized, 28m, 350, new[] { "High Protein Diet", "Normal Adult Diet" }, new[] { SI("Chapati", 2, "pcs"), SI("Paneer curry", 100, "g") }),

        // Free Clear Liquid
        new("Clear soup", CostCategory.Free, 0m, 30, new[] { "Clear Liquid", "Liquid Diet", "Full Liquid Diet", "Soft Diet" }, new[] { SI("Clear soup", 200, "ml") }),
        new("Strained juice", CostCategory.Free, 0m, 65, new[] { "Clear Liquid", "Liquid Diet", "Full Liquid Diet" }, new[] { SI("Strained juice", 150, "ml") }),
        new("Clear broth", CostCategory.Free, 0m, 25, new[] { "Clear Liquid", "Liquid Diet" }, new[] { SI("Clear broth", 200, "ml") }),

        // Enteral feed + Inactive food
        new("Kitchen Feed", CostCategory.Payable, 60m, 250, new[] { "Liquid Diet", "Full Liquid Diet", "Renal Diet" }, new[] { SI("Kitchen Feed", 250, "ml") }),
        new("Whey protein shake", CostCategory.Payable, 75m, 110, new[] { "High Protein Diet", "Renal Diet" }, new[] { SI("Whey protein powder", 30, "g"), SI("Skimmed milk", 200, "ml") }, Active: false),
    };

    private static readonly Dictionary<(string Diet, CostCategory Div), Dictionary<MealSlot, string[]>> Menus = new()
    {
        [("Soft Diet", CostCategory.Free)] = new()
        {
            [Breakfast] = new[] { "Idli + Sambar" }, [MidMorning] = new[] { "Banana" },
            [Lunch] = new[] { "Soft rice + Dal khichdi" }, [EveningSnack] = new[] { "Buttermilk" },
            [Dinner] = new[] { "Soft chapati + Mashed vegetables" }
        },
        [("Soft Diet", CostCategory.Payable)] = new()
        {
            [Breakfast] = new[] { "Idli + Sambar", "Boiled egg" }, [MidMorning] = new[] { "Buttermilk" },
            [Lunch] = new[] { "Soft rice + Dal khichdi" }, [EveningSnack] = new[] { "Buttermilk" },
            [Dinner] = new[] { "Soft rice + Dal khichdi" }
        },
        [("Cardiac Diet", CostCategory.Subsidized)] = new()
        {
            [Breakfast] = new[] { "Low-salt oats porridge" }, [MidMorning] = new[] { "Coconut water" },
            [Lunch] = new[] { "Brown rice + Low-salt dal" }, [EveningSnack] = new[] { "Fresh fruit bowl" },
            [Dinner] = new[] { "Whole wheat chapati + Low-salt vegetable curry" }
        },
        [("Cardiac Diet", CostCategory.Payable)] = new()
        {
            [Breakfast] = new[] { "Low-salt oats porridge + Fresh fruit bowl" }, [MidMorning] = new[] { "Fruit bowl" },
            [Lunch] = new[] { "Whole wheat chapati + Steamed vegetables" }, [EveningSnack] = new[] { "Fruit bowl" },
            [Dinner] = new[] { "Whole wheat chapati + Steamed vegetables" }
        },
        [("Normal Adult Diet", CostCategory.Payable)] = new()
        {
            [Breakfast] = new[] { "Dosa + Chutney" }, [MidMorning] = new[] { "Fruit bowl" },
            [Lunch] = new[] { "Rice + Dal + Vegetable curry" }, [EveningSnack] = new[] { "Tea + Biscuits" },
            [Dinner] = new[] { "Chapati + Dal" }
        },
        [("Low Residue Diet", CostCategory.Payable)] = new()
        {
            [Breakfast] = new[] { "White bread toast + Boiled egg" }, [MidMorning] = new[] { "Strained fruit juice" },
            [Lunch] = new[] { "White rice + Boiled skinless chicken" }, [EveningSnack] = new[] { "Plain biscuits" },
            [Dinner] = new[] { "Suji upma + Steamed fish" }
        },
        [("High Protein Diet", CostCategory.Subsidized)] = new()
        {
            [Breakfast] = new[] { "Egg white omelette + Whole wheat toast" }, [Lunch] = new[] { "Rice + Dal + Grilled chicken" },
            [EveningSnack] = new[] { "Sprouts chaat" }, [Dinner] = new[] { "Chapati + Paneer curry" }
        },
        [("Clear Liquid", CostCategory.Free)] = new()
        {
            [Breakfast] = new[] { "Clear soup" }, [Lunch] = new[] { "Strained juice" }, [Dinner] = new[] { "Clear broth" }
        },
    };

    private static readonly Dictionary<CostCategory, string[]> Diets = new()
    {
        [CostCategory.Free] = new[] { "Clear Liquid", "Soft Diet", "SR Diet", "DM Diet", "Normal Adult Diet" },
        [CostCategory.Payable] = new[] { "Clear Liquid", "DM Diet", "Liquid Diet", "Full Liquid Diet", "Pureed Diet", "Renal Diet", "Cardiac Diet", "Soft Diet", "Normal Adult Diet", "Low Residue Diet", "High Protein Diet" },
        [CostCategory.Subsidized] = new[] { "Clear Liquid", "Liquid Diet", "Full Liquid Diet", "Pureed Diet", "Cardiac Diet", "Soft Diet", "Normal Adult Diet", "High Protein Diet" },
    };

    public static async Task SeedAsync(AppDbContext db, IPasswordHasher hasher)
    {
        if (await db.Users.AnyAsync()) return;

        var now = DateTime.UtcNow;
        var today = OrderRules.Today();

        // ── departments & wards ──
        var deptNames = new[] { "ICU", "Cardiology", "General Medicine", "Orthopedics", "Pediatrics" };
        var depts = deptNames.Select(n => new Department { Name = n }).ToList();
        db.Departments.AddRange(depts);
        Department Dept(string n) => depts.First(d => d.Name == n);
        var bedCounts = new[] { 12, 10, 8, 8, 8, 8, 8 };
        var wardDefs = new (string, string)[] { ("Ward 1", "ICU"), ("Ward 2", "Cardiology"), ("Ward 3", "Cardiology"), ("Ward 4", "General Medicine"), ("Ward 5", "General Medicine"), ("Ward 6", "Orthopedics"), ("Ward 7", "Pediatrics") };
        var wards = wardDefs.Select((w, i) => new Ward { Name = w.Item1, Department = Dept(w.Item2), TotalBeds = bedCounts[i] }).ToList();
        db.Wards.AddRange(wards);
        Ward W(int n) => wards[n - 1];

        // ── beds (occupied + vacant per ward) ──
        var bedMap = new Dictionary<(int ward, string no), Bed>();
        for (var wi = 1; wi <= wards.Count; wi++)
        {
            for (var bn = 1; bn <= bedCounts[wi - 1]; bn++)
            {
                var bedNo = bn.ToString();
                var b = new Bed { Ward = W(wi), BedNo = bedNo };
                bedMap[(wi, bedNo)] = b;
                db.Beds.Add(b);
            }
        }

        // ── users (passwords are listed in README.md only, never shown in the UI) ──
        var hashes = new Dictionary<string, string>();
        string H(string pw) => hashes.TryGetValue(pw, out var h) ? h : hashes[pw] = hasher.Hash(pw);
        AppUser U(string name, string email, UserRole role, string pw, string dept, string desig, string hid, string phone, string? reg = null, params int[] wardNos)
        {
            var u = new AppUser { FullName = name, Email = email, Role = role, PasswordHash = H(pw), Department = dept, Designation = desig, HospitalId = hid, Phone = phone, RegistrationNo = reg };
            foreach (var n in wardNos) u.Wards.Add(new UserWard { Ward = W(n) });
            db.Users.Add(u);
            return u;
        }
        var doc1 = U("Dr. Arun Kumar", "arun.kumar@nutricare.com", UserRole.Doctor, "Doctor@123", "ICU", "Senior Consultant — Clinical Nutrition", "DOC-2019-047", "+91 98400 11145", "TNMC 201934", 1, 2, 3, 4);
        var doc2 = U("Dr. Meera Iyer", "meera.iyer@nutricare.com", UserRole.Doctor, "Doctor@123", "General Medicine", "Consultant — General Medicine", "DOC-2021-112", "+91 98400 22210", "TNMC 214556", 5, 6, 7);
        var diet1 = U("Kavya Reddy", "kavya.reddy@nutricare.com", UserRole.Dietitian, "Dietitian@123", "Clinical Nutrition", "Chief Dietitian", "DIE-2018-009", "+91 98410 33301");
        U("Anita Das", "anita.das@nutricare.com", UserRole.Dietitian, "Dietitian@123", "Clinical Nutrition", "Clinical Dietitian", "DIE-2020-021", "+91 98410 33302");
        U("Vijay Nair", "vijay.nair@nutricare.com", UserRole.Dietitian, "Dietitian@123", "Clinical Nutrition", "Clinical Dietitian", "DIE-2022-034", "+91 98410 33303");
        var nurse1 = U("Divya Nair", "divya.nair@nutricare.com", UserRole.Nurse, "Nurse@123", "ICU", "Staff Nurse", "NUR-2017-063", "+91 98420 44401", null, 1);
        var nurseW2 = U("Pooja Sharma", "pooja.sharma@nutricare.com", UserRole.Nurse, "Nurse@123", "Cardiology", "Staff Nurse", "NUR-2020-091", "+91 98420 44403", null, 2);
        var nurseW3 = U("Ananya Sen", "ananya.sen@nutricare.com", UserRole.Nurse, "Nurse@123", "Cardiology", "Staff Nurse", "NUR-2020-092", "+91 98420 44404", null, 3);
        var nurseW4 = U("Rekha Joshi", "rekha.joshi@nutricare.com", UserRole.Nurse, "Nurse@123", "General Medicine", "Staff Nurse", "NUR-2021-093", "+91 98420 44405", null, 4);
        var nurse2 = U("Sunita Rao", "sunita.rao@nutricare.com", UserRole.Nurse, "Nurse@123", "General Medicine", "Staff Nurse", "NUR-2019-088", "+91 98420 44402", null, 5);
        var nurseW6 = U("Deepa Pillai", "deepa.pillai@nutricare.com", UserRole.Nurse, "Nurse@123", "Orthopedics", "Staff Nurse", "NUR-2021-094", "+91 98420 44406", null, 6);
        var nurseW7 = U("Sneha Kulkarni", "sneha.kulkarni@nutricare.com", UserRole.Nurse, "Nurse@123", "Pediatrics", "Staff Nurse", "NUR-2022-095", "+91 98420 44407", null, 7);
        AppUser NurseForWard(string wardName) => wardName switch
        {
            "Ward 1" => nurse1,
            "Ward 2" => nurseW2,
            "Ward 3" => nurseW3,
            "Ward 4" => nurseW4,
            "Ward 5" => nurse2,
            "Ward 6" => nurseW6,
            "Ward 7" => nurseW7,
            _ => nurse1
        };
        var kitchen1 = U("Ramesh Babu", "ramesh.babu@nutricare.com", UserRole.Kitchen, "Kitchen@123", "Dietary Kitchen", "Kitchen Supervisor", "KIT-2016-005", "+91 98430 55501");
        var transport1 = U("Suresh Yadav", "suresh.yadav@nutricare.com", UserRole.Transport, "Transport@123", "Hospital Transport", "Transport Lead", "TRN-2018-014", "+91 98440 66601");
        var admin1 = U("System Admin", "admin@nutricare.com", UserRole.Admin, "Admin@123", "Administration", "System Administrator", "ADM-001", "+91 98450 77701");

        // ── diet types & food catalogue ──
        foreach (var (div, list) in Diets)
            foreach (var n in list) db.DietTypes.Add(new DietType { Name = n, Division = div });

        var catalogue = new Dictionary<(string Name, CostCategory Cat), FoodItem>();
        var code = 1;
        foreach (var f in Foods)
        {
            var item = new FoodItem
            {
                Code = $"F{code++:000}",
                Name = f.Name,
                CostCategory = f.CostCategory,
                Price = f.Price,
                CaloriesPerUnit = f.Kcal,
                IsActive = f.Active,
                UpdatedAtUtc = now
            };
            for (var idx = 0; idx < f.Items.Length; idx++)
                item.Items.Add(new FoodEntryItem { ItemName = f.Items[idx].ItemName, Quantity = f.Items[idx].Quantity, Unit = f.Items[idx].Unit, SortOrder = idx });
            foreach (var dt in f.DietTypes) item.DietTypes.Add(new FoodItemDietType { DietTypeName = dt });
            catalogue[(f.Name, f.CostCategory)] = item;
            db.FoodItems.Add(item);
        }

        // ── patients ──
        DateOnly DobFor(int age, int seedNum)
        {
            var m = ((seedNum * 3) % 12) + 1;
            var d = ((seedNum * 7) % 28) + 1;
            var y = today.Year - age - (m > today.Month || (m == today.Month && d > today.Day) ? 1 : 0);
            return new DateOnly(y, m, d);
        }
        var P = new Dictionary<string, Patient>();
        void AddP(string key, string name, int age, string sex, int ward, string bed, string cond, int daysAgo, bool admitted = true)
        {
            var num = int.Parse(key[2..]);
            var p = new Patient
            {
                Uhid = $"UHID-{20240 + num}", IpNo = $"IP-2026-{480 + num:00000}", Name = name, Age = age,
                DateOfBirth = DobFor(age, num), Sex = sex,
                Ward = W(ward), BedEntity = bedMap.TryGetValue((ward, bed), out var be) ? be : null, Bed = bed,
                Condition = cond, AdmittedOn = today.AddDays(-daysAgo), IsAdmitted = admitted,
                PasswordHash = H($"Patient@{20240 + num}")
            };
            P[key] = p; db.Patients.Add(p);
        }
        AddP("P-001", "Lakshmi Devi", 67, "F", 1, "4", "Post-abdominal surgery", 15);
        AddP("P-002", "Kiran Rao", 54, "M", 1, "7", "Septic shock", 13);
        AddP("P-003", "Aisha Khan", 45, "F", 1, "11", "Post-ICU stabilization", 12);
        AddP("P-004", "Tarun Mehta", 62, "M", 2, "2", "Congestive heart failure", 11);
        AddP("P-005", "Priya Nair", 38, "F", 2, "8", "Post-cardiac catheterization", 10);
        AddP("P-006", "Suresh Iyer", 71, "M", 3, "1", "Arrhythmia management", 9);
        AddP("P-007", "Fatima Sheikh", 29, "F", 4, "5", "Recovering from pneumonia", 8);
        AddP("P-008", "Rohan Kapoor", 55, "M", 5, "3", "Post-GI surgery", 7);
        AddP("P-009", "Anjali Verma", 48, "F", 6, "2", "Post hip replacement", 6);
        AddP("P-010", "Arjun Patel", 8, "M", 7, "1", "Febrile illness", 5);
        AddP("P-011", "Nisha Bhat", 41, "F", 4, "9", "Post-surgical recovery", 90, false);
        AddP("P-012", "Chetan Naik", 66, "M", 6, "6", "Post-knee replacement", 98, false);
        AddP("P-013", "Yash Tiwari", 5, "M", 7, "3", "Paediatric febrile illness", 102, false);
        AddP("P-014", "Bala Murugan", 58, "M", 1, "2", "Post-operative ICU care", 110, false);
        AddP("P-015", "Meena Krishnan", 44, "F", 2, "5", "Hypertension with chest pain", 4);
        AddP("P-016", "Ravi Shankar", 63, "M", 4, "2", "Dysphagia post-stroke", 3);
        AddP("P-017", "Neha Joshi", 35, "F", 1, "5", "Pre-endoscopy preparation", 2);
        AddP("P-018", "Dinesh Menon", 52, "M", 6, "4", "Post fracture fixation", 1);
        AddP("P-021", "Sunita Das", 57, "F", 1, "9", "Acute pancreatitis", 0);
        AddP("P-022", "Vikram Singh", 63, "M", 2, "4", "Acute myocardial infarction", 0);
        AddP("P-023", "Lata Pillai", 46, "F", 3, "6", "Atrial fibrillation", 0);
        AddP("P-024", "Mohan Reddy", 71, "M", 4, "3", "Type 2 diabetes with ketosis", 0);
        AddP("P-025", "Gita Bose", 34, "F", 5, "8", "Gastroenteritis with dehydration", 0);
        AddP("P-026", "Sanjay Gupta", 59, "M", 6, "1", "Hip fracture, pre-operative", 0);
        AddP("P-027", "Ishita Rao", 6, "F", 7, "5", "Severe pneumonia", 0);

        AppUser DoctorFor(Patient p) => p.Ward.Name is "Ward 5" or "Ward 6" or "Ward 7" ? doc2 : doc1;

        static DateTime IstUtc(DateOnly d, int h, int m) =>
            DateTime.SpecifyKind(d.ToDateTime(new TimeOnly(h, m)).AddHours(-5.5), DateTimeKind.Utc);

        static (int h, int m) SlotSchedule(MealSlot slot) => slot switch
        {
            EarlyMorning => (6, 0),
            Breakfast => (8, 0),
            MidMorning => (10, 30),
            Lunch => (12, 30),
            EveningSnack => (16, 0),
            Dinner => (19, 0),
            Bedtime => (21, 30),
            _ => (12, 0)
        };

        var todayPastSlots = Enum.GetValues<MealSlot>()
            .Where(sl => { var (h, m) = SlotSchedule(sl); return IstUtc(today, h, m) <= now; })
            .OrderBy(sl => sl)
            .ToList();

        MealSlot? todayUnackSlot = todayPastSlots.Count >= 1 ? todayPastSlots[^1] : null;
        MealSlot? todayPendingDeliverySlot = todayPastSlots.Count >= 2 ? todayPastSlots[^2] : null;
        MealSlot? todayAwaitingSignoffSlot = todayPastSlots.Count >= 3 ? todayPastSlots[^3] : null;

        var dispatchMap = new Dictionary<(DateOnly date, MealSlot slot, string wardName), DispatchReport>();

        // ── helper that builds an order with plan + meal tracking ──
        DietOrder Build(OrderSeed s, bool active, int startDaysAgo, string notes)
        {
            var p = P[s.Key];
            var startDate = today.AddDays(-startDaysAgo);
            var freezeFloor = IstUtc(startDate, 4, 30);
            var o = new DietOrder
            {
                Patient = p, OrderedByDoctor = DoctorFor(p), AssignedDietitian = diet1,
                PatientType = s.PatientType,
                PlanningMode = s.PatientType is PatientType.Icu or PatientType.PostSurgery
                    ? PlanningMode.DayByDay
                    : PlanningMode.FullDuration,
                Mode = s.Mode, Division = s.Div, DietName = s.Diet, SubType = s.Sub, Days = s.Days,
                StartDate = startDate, ClinicalNotes = notes, Remarks = "",
                ChartPrescribed = s.Chart, Confirmation = s.Conf, Frozen = s.Frozen, NpoAcknowledged = s.Ack,
                FrozenAtUtc = s.Frozen ? (freezeFloor > now ? now.AddMinutes(-30) : freezeFloor) : null, IsActive = active,
                AssessmentJson = (s.Chart || s.DraftSaved) ? Assessment(p, s.Mode == FeedingMode.Npo, s.Sub) : "{}"
            };
            // P-018 was frozen a few minutes ago so the dietitian's 10-minute edit window is still open in the demo
            if (s.Key == "P-018" && s.Frozen && startDaysAgo == 0) o.FrozenAtUtc = now.AddMinutes(-4);
            void AddSlotPlanItems(int dayNum, MealSlot slot, string[]? overrideNames = null)
            {
                if (s.Mode == FeedingMode.Oral)
                {
                    var names = overrideNames ?? (s.Div.HasValue && Menus.TryGetValue((s.Diet!, s.Div.Value), out var menu) && menu.TryGetValue(slot, out var txt)
                        ? txt : new[] { s.Diet! });
                    foreach (var n in names)
                    {
                        FoodItem? fi = null;
                        if (s.Div.HasValue) catalogue.TryGetValue((n, s.Div.Value), out fi);
                        o.PlanItems.Add(new MealPlanItem
                        {
                            DayNumber = dayNum, Slot = slot, FoodItem = fi, FoodCode = fi?.Code ?? "", FoodName = fi?.Name ?? n,
                            ItemsSummary = fi != null ? Labels.FoodItemsSummary(fi.Items) : "",
                            CostCategory = fi != null ? fi.CostCategory.ToString() : (s.Div?.ToString() ?? ""),
                            Price = fi?.Price ?? 0m,
                            Quantity = 1, Unit = "serving", Calories = fi?.CaloriesPerUnit ?? 0, Instruction = ""
                        });
                    }
                }
                else if (s.Mode == FeedingMode.Enteral)
                {
                    var kf = catalogue[("Kitchen Feed", CostCategory.Payable)];
                    o.PlanItems.Add(new MealPlanItem
                    {
                        DayNumber = dayNum, Slot = slot, FoodItem = kf, FoodCode = kf.Code, FoodName = kf.Name,
                        ItemsSummary = Labels.FoodItemsSummary(kf.Items),
                        CostCategory = kf.CostCategory.ToString(), Price = kf.Price,
                        Quantity = 1, Unit = "serving", Calories = kf.CaloriesPerUnit, Instruction = "Slow bolus, head end 30°"
                    });
                }
                else
                    o.PlanItems.Add(new MealPlanItem { DayNumber = dayNum, Slot = slot, FoodCode = "", FoodName = s.Sub!, ItemsSummary = "", CostCategory = "", Price = 0m, Quantity = 1, Unit = "bag", Calories = 600, Instruction = "Run over 8 hours" });
            }

            if ((s.Chart || s.DraftSaved) && s.Mode != FeedingMode.Npo)
            {
                if (s.DayMenus != null)
                {
                    foreach (var (dayNum, dayMenu) in s.DayMenus.OrderBy(kv => kv.Key))
                        foreach (var (slot, names) in dayMenu.OrderBy(kv => kv.Key))
                            AddSlotPlanItems(dayNum, slot, names);
                }
                else
                {
                    var planDays = s.RepeatAllDays ? Enumerable.Range(1, s.Days) : new[] { 1 };
                    foreach (var dayNum in planDays)
                        foreach (var slot in s.Slots)
                            AddSlotPlanItems(dayNum, slot);
                }
            }

            if (s.Frozen && s.Mode != FeedingMode.Npo)
                foreach (var day in Enumerable.Range(1, s.Days))
                {
                    var daySlots = s.DayMenus != null
                        ? (s.DayMenus.TryGetValue(day, out var dmPlan) ? dmPlan.Keys.OrderBy(x => x).ToArray() : Array.Empty<MealSlot>())
                        : (s.RepeatAllDays || day == 1 ? s.Slots : Array.Empty<MealSlot>());
                    foreach (var slot in daySlots)
                    {
                        M m = Pend;
                        if (s.Meals != null && s.Meals.TryGetValue(day, out var dm) && dm.TryGetValue(slot, out var mm)) m = mm;
                        else if (day < s.Day) m = Full;   // earlier days default to fully consumed

                        var mealDate = o.StartDate.AddDays(day - 1);
                        var (sh, sm) = SlotSchedule(slot);
                        var tSlot = IstUtc(mealDate, sh, sm);
                        var tPrep = tSlot.AddMinutes(-50);
                        var tDisp = tSlot.AddMinutes(-25);
                        var tDeliv = tSlot;
                        var tRecv = tDeliv.AddMinutes(10);
                        var tReport = tRecv.AddMinutes(35);

                        if (mealDate > today || (mealDate == today && tSlot > now))
                        {
                            m = Pend;
                        }
                        else if (mealDate == today)
                        {
                            if (slot == todayUnackSlot)
                                m = Disp;
                            else if (slot == todayPendingDeliverySlot)
                                m = p.Ward.Name == "Ward 3" ? Disp : (m.Stage < MealStage.Received ? Full : m);
                            else if (slot == todayAwaitingSignoffSlot)
                                m = p.Ward.Name == (slot == EarlyMorning ? "Ward 3" : "Ward 2") ? Deliv : (m.Stage < MealStage.Received ? Full : m);
                            else if (m.Stage < MealStage.Received)
                                m = Full;
                        }

                        if (m.Stage == MealStage.Received && tRecv > now) m = Deliv;
                        if (m.Stage == MealStage.Delivered && tDeliv > now) m = Disp;
                        if (m.Stage == MealStage.Dispatched && tDisp > now) m = Pend;
                        if (m.Stage == MealStage.Prepared && tPrep > now) m = Pend;

                        var resp = m.Stage == MealStage.Received && tReport <= now ? m.R : ConsumptionResponse.None;
                        var reason = resp != ConsumptionResponse.None ? m.Reason : null;

                        var t = new MealTracking
                        {
                            Day = day, Slot = slot, Stage = m.Stage,
                            SentToKitchenAtUtc = OrderRules.ReleaseTimeUtc(o, day, o.FrozenAtUtc ?? now),
                            IsRevised = mealDate == today && s.Key == "P-003" && slot == Dinner,
                            Response = resp, Reason = reason
                        };
                        if (m.Stage >= MealStage.Prepared) t.PreparedAtUtc = tPrep;
                        if (m.Stage >= MealStage.Dispatched)
                        {
                            t.DispatchedAtUtc = tDisp;
                            if (!dispatchMap.TryGetValue((mealDate, slot, p.Ward.Name), out var dr))
                            {
                                dr = new DispatchReport { Ward = p.Ward, DispatchedBy = kitchen1, CreatedAt = tDisp };
                                dispatchMap[(mealDate, slot, p.Ward.Name)] = dr;
                                db.DispatchReports.Add(dr);
                            }
                            t.DispatchReport = dr;
                        }
                        if (m.Stage >= MealStage.Delivered) t.DeliveredAtUtc = tDeliv;
                        if (m.Stage >= MealStage.Received) { t.ReceivedAtUtc = tRecv; t.ReceivedBy = NurseForWard(p.Ward.Name); }
                        if (resp != ConsumptionResponse.None) t.ReportedAtUtc = tReport;
                        o.Meals.Add(t);
                    }
                }
            db.DietOrders.Add(o);
            return o;
        }

        // ── today's orders (one active per patient) ──
        var C = ConfirmationStatus.Confirmed; var NA = ConfirmationStatus.NotApplicable;
        Dictionary<MealSlot, string[]> MDay(params (MealSlot slot, string[] foods)[] items) => items.ToDictionary(x => x.slot, x => x.foods);

        var p003Menus = new Dictionary<int, Dictionary<MealSlot, string[]>>
        {
            [1] = MDay(
                (Breakfast, new[] { "Idli + Sambar", "Boiled egg" }),
                (MidMorning, new[] { "Buttermilk" }),
                (Lunch, new[] { "Soft rice + Dal khichdi" }),
                (EveningSnack, new[] { "Buttermilk" }),
                (Dinner, new[] { "Soft rice + Dal khichdi" })),
            [2] = MDay(
                (Breakfast, new[] { "Idli + Sambar" }),
                (MidMorning, new[] { "Boiled egg" }),
                (Lunch, new[] { "Soft rice + Dal khichdi", "Buttermilk" }),
                (Dinner, new[] { "Idli + Sambar" })),
            [3] = MDay(
                (EarlyMorning, new[] { "Buttermilk" }),
                (Breakfast, new[] { "Boiled egg" }),
                (Lunch, new[] { "Soft rice + Dal khichdi" }),
                (EveningSnack, new[] { "Idli + Sambar" }),
                (Dinner, new[] { "Buttermilk" }))
        };

        var p005Menus = new Dictionary<int, Dictionary<MealSlot, string[]>>
        {
            [1] = MDay(
                (Breakfast, new[] { "Dosa + Chutney" }),
                (MidMorning, new[] { "Fruit bowl" }),
                (Lunch, new[] { "Rice + Dal + Vegetable curry" }),
                (EveningSnack, new[] { "Tea + Biscuits" }),
                (Dinner, new[] { "Chapati + Dal" })),
            [2] = MDay(
                (Breakfast, new[] { "Idli + Sambar", "Boiled egg" }),
                (MidMorning, new[] { "Buttermilk" }),
                (Lunch, new[] { "Chapati + Dal" }),
                (EveningSnack, new[] { "Fruit bowl" }),
                (Dinner, new[] { "Rice + Dal + Vegetable curry" }))
        };

        var seeds = new List<(OrderSeed s, string notes)>
        {
            (new("P-001", PatientType.PostSurgery, FeedingMode.Npo, null, null, "Post-operative", 2, 1, true, NA, true, true, Array.Empty<MealSlot>()), "Keep NPO until the surgical review."),
            (new("P-002", PatientType.Icu, FeedingMode.Parenteral, null, null, "TPN (Total Parenteral Nutrition)", 7, 2, true, NA, true, false, SPN,
                new() { [2] = D((EarlyMorning, Full), (Lunch, Part("Bag paused for line flush")), (Bedtime, Disp)) }, RepeatAllDays: true), "Septic shock, gut rest."),
            (new("P-003", PatientType.Icu, FeedingMode.Oral, CostCategory.Payable, "Soft Diet", null, 3, 1, true, C, true, false, S5,
                new() { [1] = D((Breakfast, Full), (MidMorning, Full), (Lunch, Part("Felt full early")), (EveningSnack, Deliv), (Dinner, Disp)) }, DayMenus: p003Menus), "Step-up diet after ICU."),
            (new("P-004", PatientType.InPatient, FeedingMode.Oral, CostCategory.Subsidized, "Cardiac Diet", null, 5, 1, true, C, false, false, S5, RepeatAllDays: true), "Low salt, fluid limit 1.5 L."),
            (new("P-005", PatientType.PostSurgery, FeedingMode.Oral, CostCategory.Payable, "Normal Adult Diet", null, 4, 2, true, C, true, false, S5,
                new() { [2] = D((Breakfast, Full), (MidMorning, Full), (Lunch, Recv), (EveningSnack, Prep), (Dinner, Pend)) }, DayMenus: p005Menus), "Routine post-procedure diet."),
            (new("P-006", PatientType.Icu, FeedingMode.Enteral, null, null, "Kitchen Feed", 7, 3, true, NA, true, false, S7,
                new() { [2] = D((EveningSnack, Part("Feed paused after vomiting once"))),
                        [3] = D((EarlyMorning, Full), (Breakfast, NotC("Patient uncomfortable, feed stopped")), (MidMorning, Deliv), (Lunch, Disp), (EveningSnack, Prep), (Dinner, Pend), (Bedtime, Disp)) }, RepeatAllDays: true), "NG tube feeding."),
            (new("P-007", PatientType.InPatient, FeedingMode.Oral, CostCategory.Free, "Soft Diet", null, 5, 1, true, C, true, false, S5,
                new() { [1] = D((Breakfast, Full), (MidMorning, Full), (Lunch, Full), (EveningSnack, Recv), (Dinner, Pend)) }, RepeatAllDays: true), "Appetite improving."),
            (new("P-008", PatientType.PostSurgery, FeedingMode.Oral, CostCategory.Payable, "Low Residue Diet", null, 6, 1, true, ConfirmationStatus.Declined, false, false, S5), "Low residue after GI surgery."),
            (new("P-009", PatientType.PostSurgery, FeedingMode.Oral, CostCategory.Subsidized, "High Protein Diet", null, 3, 2, true, C, true, false, S4,
                new() { [1] = D((Breakfast, NotC("Nausea, refused food")), (Lunch, Full)) }), "High protein for wound healing."),
            (new("P-010", PatientType.InPatient, FeedingMode.Oral, CostCategory.Free, "Clear Liquid", null, 5, 1, false, NA, false, false, Array.Empty<MealSlot>()), "Febrile, tolerating sips."),
            (new("P-015", PatientType.InPatient, FeedingMode.Oral, CostCategory.Payable, "Normal Adult Diet", null, 5, 1, true, ConfirmationStatus.Pending, false, false, S4B, RepeatAllDays: true), "Hypertension, normal diet with less salt."),
            (new("P-016", PatientType.InPatient, FeedingMode.Enteral, null, null, "Kitchen Feed", 5, 1, true, NA, false, false, S3, RepeatAllDays: true), "Dysphagia, tube feeding."),
            (new("P-017", PatientType.PostSurgery, FeedingMode.Npo, null, null, "Pre-procedure", 1, 1, true, NA, false, false, Array.Empty<MealSlot>()), "NPO for endoscopy."),
            (new("P-018", PatientType.PostSurgery, FeedingMode.Oral, CostCategory.Free, "Soft Diet", null, 5, 1, true, C, true, false, S4,
                new() { [1] = D((Breakfast, Pend), (Lunch, Prep), (EveningSnack, Pend), (Dinner, Pend)) }), "Post fixation, soft diet."),
            (new("P-021", PatientType.Icu, FeedingMode.Oral, CostCategory.Payable, "Soft Diet", null, 3, 1, false, NA, false, false, Array.Empty<MealSlot>()), "Monitor oral intake after acute pancreatitis."),
            (new("P-022", PatientType.InPatient, FeedingMode.Oral, CostCategory.Subsidized, "Cardiac Diet", null, 5, 1, false, NA, false, false, S5, RepeatAllDays: true, DraftSaved: true), "Low salt cardiac diet, draft in progress."),
            (new("P-023", PatientType.PostSurgery, FeedingMode.Oral, CostCategory.Payable, "Normal Adult Diet", null, 3, 1, true, ConfirmationStatus.Pending, false, false, S4), "Post-procedure recovery diet, Day 1 planned."),
        };
        var built = new Dictionary<string, DietOrder>();
        foreach (var (s, notes) in seeds) built[s.Key] = Build(s, true, s.Day - 1, notes);
        built["P-001"].FoodAllergy = "Shellfish, prawns";
        built["P-001"].DrugAllergy = "Penicillin";
        built["P-003"].FoodAllergy = "Peanuts";
        built["P-003"].DrugAllergy = "Sulfa drugs";
        built["P-004"].FoodAllergy = "Lactose / cow's milk";
        built["P-008"].DrugAllergy = "NSAIDs (Ibuprofen)";
        built["P-021"].FoodAllergy = "Tree nuts";
        built["P-021"].DrugAllergy = "Aspirin";

        // seed v2 revision on P-003 (frozen ICU order, Day 1 Dinner flagged Revised and not yet dispatched)
        var p003 = built["P-003"];
        p003.CurrentVersion = 2;
        var p003V1Snapshot = System.Text.Json.JsonSerializer.Serialize(p003.PlanItems
            .OrderBy(i => i.DayNumber).ThenBy(i => i.Slot)
            .Select(i => new
            {
                i.DayNumber, Slot = Labels.Slot(i.Slot), i.FoodItemId, i.FoodCode,
                FoodName = i.DayNumber == 1 && i.Slot == Dinner ? "Buttermilk" : i.FoodName,
                i.Quantity, i.Unit,
                Calories = i.DayNumber == 1 && i.Slot == Dinner ? 40 : i.Calories,
                i.Instruction
            }));
        var p003V2Snapshot = System.Text.Json.JsonSerializer.Serialize(p003.PlanItems
            .Where(i => i.DayNumber == 1 && i.Slot == Dinner)
            .Select(i => new
            {
                i.DayNumber, Slot = Labels.Slot(i.Slot), i.FoodItemId, i.FoodCode,
                i.FoodName, i.Quantity, i.Unit, i.Calories, i.Instruction
            }));
        db.PlanVersions.AddRange(
            new PlanVersion
            {
                DietOrder = p003, VersionNumber = 1, RevisedBy = diet1,
                RevisedAtUtc = p003.FrozenAtUtc ?? now.AddHours(-4),
                SnapshotJson = p003V1Snapshot, ChangedSlots = "Initial frozen plan"
            },
            new PlanVersion
            {
                DietOrder = p003, VersionNumber = 2, RevisedBy = diet1,
                RevisedAtUtc = now.AddMinutes(-35),
                SnapshotJson = p003V2Snapshot, ChangedSlots = "Day 1 (Dinner)"
            });

        // ── past admissions (history) ──
        void Past(string key, int daysAgo, FeedingMode mode, CostCategory? div, string? diet, string? sub, MealSlot[] slots)
        {
            var s = new OrderSeed(key, PatientType.InPatient, mode, div, diet, sub, 3, 4, true, mode == FeedingMode.Oral ? C : NA, true, false, slots, RepeatAllDays: true);
            Build(s, false, daysAgo, "Completed course.");
        }
        Past("P-003", 76, FeedingMode.Oral, CostCategory.Payable, "Normal Adult Diet", null, S3);
        Past("P-005", 72, FeedingMode.Oral, CostCategory.Payable, "Cardiac Diet", null, S3);
        Past("P-007", 70, FeedingMode.Oral, CostCategory.Free, "Soft Diet", null, S3);
        Past("P-009", 74, FeedingMode.Oral, CostCategory.Subsidized, "High Protein Diet", null, S3);
        Past("P-011", 87, FeedingMode.Enteral, null, null, "Kitchen Feed", S4);
        Past("P-012", 95, FeedingMode.Oral, CostCategory.Payable, "Normal Adult Diet", null, S3);
        Past("P-013", 99, FeedingMode.Oral, CostCategory.Free, "Soft Diet", null, S3);
        Past("P-014", 107, FeedingMode.Parenteral, null, null, "TPN (Total Parenteral Nutrition)", SPN);

        await db.SaveChangesAsync();

        // mark acknowledged on each seeded dispatch report only when its own meals are Delivered or Received
        foreach (var dr in dispatchMap.Values)
        {
            if (dr.Meals.Count == 0 || !dr.Meals.All(m => m.Stage >= MealStage.Delivered)) continue;
            var earliestDisp = dr.Meals.Where(m => m.DispatchedAtUtc.HasValue).Select(m => m.DispatchedAtUtc!.Value).Min();
            dr.AcknowledgedBy = transport1;
            dr.AcknowledgedAtUtc = earliestDisp.AddMinutes(7);
        }

        // mark today's already-dispatched Oral meal slots as sensory approved so dispatch consistency holds
        var approvedToday = db.DietOrders.Local
            .Where(o => o.Mode == FeedingMode.Oral)
            .SelectMany(o => o.Meals.Where(m => o.StartDate.AddDays(m.Day - 1) == today && m.Stage >= MealStage.Dispatched)
                .Select(m => new { m.Slot, DispAt = m.DispatchedAtUtc ?? now }))
            .GroupBy(x => x.Slot)
            .Select(g => new { Slot = g.Key, DispAt = g.Min(x => x.DispAt) })
            .ToList();
        foreach (var a in approvedToday)
            db.SensoryApprovals.Add(new SensoryApproval { Date = today, Slot = a.Slot, ApprovedBy = diet1, ApprovedAtUtc = a.DispAt.AddMinutes(-5) });

        // ── meal quality feedbacks (covering all 5 ratings, with and without comments, plus some pending) ──
        var feedbackSamples = new (FeedbackRating rating, string? comment)[]
        {
            (FeedbackRating.Excellent, "Meal temperature, taste, and portion size were well received."),
            (FeedbackRating.VeryGood, null),
            (FeedbackRating.Good, "Soft consistency suited the patient well."),
            (FeedbackRating.Fair, "Patient felt the dish could use a little more seasoning."),
            (FeedbackRating.Poor, "Patient experienced nausea and found the food unappetizing."),
            (FeedbackRating.VeryGood, "Fresh and easy to digest."),
            (FeedbackRating.Good, null),
            (FeedbackRating.Excellent, null)
        };
        var activeFeedbackPlan = new Dictionary<(string uhid, int day, MealSlot slot), (FeedbackRating rating, string? comment)>
        {
            [("UHID-20242", 1, EarlyMorning)] = (FeedbackRating.Good, null),
            [("UHID-20242", 1, Lunch)] = (FeedbackRating.Poor, "Mild nausea reported during infusion."),
            [("UHID-20242", 2, EarlyMorning)] = (FeedbackRating.Excellent, "Patient tolerated early-morning feed well."),
            [("UHID-20242", 2, Lunch)] = (FeedbackRating.Good, null),
            [("UHID-20243", 1, MidMorning)] = (FeedbackRating.VeryGood, "Patient liked the soft preparation and finished easily."),
            [("UHID-20245", 1, Breakfast)] = (FeedbackRating.VeryGood, "Served warm and easy to eat."),
            [("UHID-20245", 1, MidMorning)] = (FeedbackRating.Good, null),
            [("UHID-20245", 2, Breakfast)] = (FeedbackRating.Excellent, "Serving temperature and taste were very good."),
            [("UHID-20246", 3, EarlyMorning)] = (FeedbackRating.Fair, "Feed tolerance was fair; slightly thick consistency."),
            [("UHID-20247", 1, Breakfast)] = (FeedbackRating.Good, "Comfortable swallowing, adequate portion."),
            [("UHID-20249", 1, Breakfast)] = (FeedbackRating.Poor, "Patient had nausea and could not tolerate the meal."),
            [("UHID-20249", 1, Lunch)] = (FeedbackRating.VeryGood, null)
        };
        var sampleIdx = 0;
        foreach (var order in db.DietOrders.Local.OrderBy(o => o.Id))
        {
            var wardNurse = order.Patient.Ward.Name is "Ward 5" or "Ward 6" or "Ward 7" ? nurse2 : nurse1;
            foreach (var meal in order.Meals.Where(m => m.Response != ConsumptionResponse.None).OrderBy(m => m.Day).ThenBy(m => m.Slot))
            {
                var fbTime = (meal.ReportedAtUtc ?? now.AddMinutes(-15)).AddMinutes(8);
                if (fbTime > now) fbTime = now.AddMinutes(-1);

                if (order.IsActive && activeFeedbackPlan.TryGetValue((order.Patient.Uhid, meal.Day, meal.Slot), out var spec))
                {
                    db.MealFeedbacks.Add(new MealFeedback
                    {
                        PatientId = order.PatientId, OrderId = order.Id, DayNumber = meal.Day, MealSlot = meal.Slot,
                        Rating = spec.rating, Comment = spec.comment,
                        SubmittedByNurseId = wardNurse.Id, SubmittedAtUtc = fbTime
                    });
                    continue;
                }

                // Leave active today's non-mapped reported meals (e.g. P-003 Breakfast/Lunch, P-002 EarlyMorning, P-005 MidMorning)
                // and every 4th past-day meal without feedback so "Feedback pending" appears consistently.
                if (order.IsActive && order.StartDate.AddDays(meal.Day - 1) == today) continue;
                if (sampleIdx % 4 == 3) { sampleIdx++; continue; }

                var (rating, comment) = feedbackSamples[sampleIdx % feedbackSamples.Length];
                sampleIdx++;
                db.MealFeedbacks.Add(new MealFeedback
                {
                    PatientId = order.PatientId, OrderId = order.Id, DayNumber = meal.Day, MealSlot = meal.Slot,
                    Rating = rating, Comment = comment,
                    SubmittedByNurseId = wardNurse.Id, SubmittedAtUtc = fbTime
                });
            }
        }

        // ── queries (one chat thread per patient + pair of roles; Transport ward queries have no patient) ──
        Query Q(string? key, int? ward, AppUser from, UserRole fromRole, UserRole to, QueryStatus st, AppUser? resolvedBy, int minutesAgo, params (AppUser who, UserRole role, string text, int minsAgo)[] msgs)
        {
            var subj = msgs[0].text.Length <= 60 ? msgs[0].text.TrimEnd('.', '?', '!') : msgs[0].text[..57].TrimEnd() + "...";
            var q = new Query { CreatedBy = from, FromRole = fromRole, ToRole = to, Text = msgs[0].text, Subject = subj, Status = st, CreatedAt = now.AddMinutes(-minutesAgo) };
            if (key != null) q.Patient = P[key];
            if (ward != null) q.Ward = W(ward.Value);
            foreach (var m in msgs) q.Messages.Add(new QueryMessage { Sender = m.who, SenderRole = m.role, Text = m.text, CreatedAt = now.AddMinutes(-m.minsAgo) });
            q.LastActivityAt = q.Messages.Max(m => m.CreatedAt);
            if (st == QueryStatus.Resolved && resolvedBy != null)
            {
                q.ResolvedBy = resolvedBy;
                q.ResolvedAtUtc = q.LastActivityAt.AddMinutes(5);
            }
            db.Queries.Add(q);
            return q;
        }
        // Nurse ↔ Doctor
        Q("P-004", null, nurse1, UserRole.Nurse, UserRole.Doctor, QueryStatus.Pending, null, 300,
            (nurse1, UserRole.Nurse, "Patient wants to know if he can have extra fluids in the afternoon. He is on the cardiac diet.", 300),
            (doc1, UserRole.Doctor, "Keep total fluids within 1.5 L per day. Extra tea is fine in moderation.", 280),
            (nurse1, UserRole.Nurse, "Thank you doctor. Is coconut water also counted in the 1.5 L?", 40));
        Q("P-001", null, nurse1, UserRole.Nurse, UserRole.Doctor, QueryStatus.Resolved, doc1, 480,
            (nurse1, UserRole.Nurse, "Patient is NPO and asking for sips of water because of a dry mouth. Is it allowed?", 480),
            (doc1, UserRole.Doctor, "Ice chips only, up to 30 ml per hour. Keep NPO otherwise until the surgical review.", 455));
        Q("P-017", null, nurse1, UserRole.Nurse, UserRole.Doctor, QueryStatus.Pending, null, 150,
            (nurse1, UserRole.Nurse, "Please confirm the endoscopy slot so that the NPO timing can be planned.", 150));
        Q("P-002", null, doc1, UserRole.Doctor, UserRole.Nurse, QueryStatus.Pending, null, 110,
            (doc1, UserRole.Doctor, "Please monitor hourly urine output and TPN tolerance overnight.", 110));
        Q("P-003", null, doc1, UserRole.Doctor, UserRole.Nurse, QueryStatus.Pending, null, 130,
            (doc1, UserRole.Doctor, "Please record the fluid intake for this patient for the next 24 hours.", 130),
            (nurse1, UserRole.Nurse, "Noted, intake is being recorded every shift. Should we log oral sips separately?", 90));
        // Dietitian ↔ Doctor
        Q("P-007", null, diet1, UserRole.Dietitian, UserRole.Doctor, QueryStatus.Pending, null, 105,
            (diet1, UserRole.Dietitian, "Appetite is improving after pneumonia. Can the calorie target be raised from 2000 to 2200 kcal?", 105));
        Q("P-008", null, diet1, UserRole.Dietitian, UserRole.Doctor, QueryStatus.Pending, null, 200,
            (diet1, UserRole.Dietitian, "Patient declined the Payable category for Low Residue Diet (reported by the nurse). Can the category be changed to Free of cost?", 200));
        Q("P-003", null, diet1, UserRole.Dietitian, UserRole.Doctor, QueryStatus.Resolved, diet1, 75,
            (diet1, UserRole.Dietitian, "Planning to skip the Mid-Morning and Bedtime slots for the Soft Diet since intake is already low. Is that okay?", 75),
            (doc1, UserRole.Doctor, "Fine, but keep the evening snack and review in two days.", 50));
        Q("P-004", null, doc1, UserRole.Doctor, UserRole.Dietitian, QueryStatus.Pending, null, 95,
            (doc1, UserRole.Doctor, "Please keep the sodium below 2 g per day in the cardiac diet.", 95));
        // Nurse ↔ Dietitian (P-008 declined category keeps "Queried" status while Pending)
        var declined = Q("P-008", null, nurse2, UserRole.Nurse, UserRole.Dietitian, QueryStatus.Pending, null, 260,
            (nurse2, UserRole.Nurse, "Patient wants a lighter option for the Payable category. Can it be changed?", 260),
            (diet1, UserRole.Dietitian, "Understood. I am checking with the doctor.", 240),
            (nurse2, UserRole.Nurse, "Patient declined the Payable category for Low Residue Diet. Can the category be changed?", 30));
        Q("P-001", null, diet1, UserRole.Dietitian, UserRole.Nurse, QueryStatus.Pending, null, 65,
            (diet1, UserRole.Dietitian, "Please confirm once the patient is ready to transition from NPO to clear liquids.", 65));
        // Kitchen ↔ Dietitian
        Q("P-003", null, kitchen1, UserRole.Kitchen, UserRole.Dietitian, QueryStatus.Pending, null, 55,
            (kitchen1, UserRole.Kitchen, "Soft diet items for this patient need ragi porridge, but ragi flour is out of stock. Can it be replaced with rice porridge?", 55));
        Q("P-005", null, diet1, UserRole.Dietitian, UserRole.Kitchen, QueryStatus.Pending, null, 80,
            (diet1, UserRole.Dietitian, "Please prepare low-oil chapati and dal for dinner for this patient.", 80));
        Q("P-007", null, kitchen1, UserRole.Kitchen, UserRole.Dietitian, QueryStatus.Resolved, diet1, 210,
            (kitchen1, UserRole.Kitchen, "Should the soft diet buttermilk be served plain without salt?", 210),
            (diet1, UserRole.Dietitian, "Yes, serve plain unsalted buttermilk.", 190));
        // Transport ↔ Nurse (ward) / Kitchen
        Q(null, 1, transport1, UserRole.Transport, UserRole.Nurse, QueryStatus.Resolved, nurse1, 220,
            (transport1, UserRole.Transport, "Ward 1 lift is under maintenance. Which entrance should we use for the meal trolley?", 220),
            (nurse1, UserRole.Nurse, "Please use the service entrance near the pantry.", 200));
        Q(null, 2, nurse1, UserRole.Nurse, UserRole.Transport, QueryStatus.Pending, null, 120,
            (nurse1, UserRole.Nurse, "The Dinner trolley reached Ward 2 very late yesterday. Please deliver 15 minutes earlier today.", 120));
        Q(null, 5, transport1, UserRole.Transport, UserRole.Nurse, QueryStatus.Pending, null, 35,
            (transport1, UserRole.Transport, "Nobody is at the Ward 5 nursing station to receive the trolley. Who should we hand over to?", 35));
        Q(null, null, transport1, UserRole.Transport, UserRole.Kitchen, QueryStatus.Pending, null, 45,
            (transport1, UserRole.Transport, "The Dinner trolley is missing two ward labels. Please re-label before dispatch.", 45));

        // ── notifications ──
        db.Notifications.AddRange(
            new Notification { Role = UserRole.Dietitian, Title = "New diet order", Body = "Arjun Patel (UHID-20250) · Oral Diet → Free of cost → Clear Liquid", Kind = "order", CreatedAt = now.AddMinutes(-90) },
            new Notification { Role = UserRole.Nurse, WardId = W(2).Id, Title = "Confirm diet category", Body = "Meena Krishnan (UHID-20255) · Oral Diet → Payable → Normal Adult Diet", Kind = "order", CreatedAt = now.AddMinutes(-60) },
            new Notification { Role = UserRole.Kitchen, Title = "Chart sent to kitchen", Body = "Dinesh Menon · Oral Diet → Free of cost → Soft Diet", Kind = "order", CreatedAt = now.AddMinutes(-45) },
            new Notification { Role = UserRole.Nurse, WardId = W(1).Id, Title = "Diet plan revised for Aisha Khan (UHID-20243) – Day 1 (Dinner)", Body = "Oral Diet → Payable → Soft Diet", Kind = "order", CreatedAt = now.AddMinutes(-35) },
            new Notification { Role = UserRole.Kitchen, Title = "Diet plan revised for Aisha Khan (UHID-20243) – Day 1 (Dinner)", Body = "Oral Diet → Payable → Soft Diet", Kind = "order", CreatedAt = now.AddMinutes(-35) });

        await db.SaveChangesAsync();

        // link Q-005 to the declined order (doctor sees "View query" on the Food Status tab)
        built["P-008"].DeclinedQueryId = declined.Id;

        // ── lab tests (sample pending & reported tests across dates, OrderNo, Mandatory, Low/High) ──
        var todayStartUtc = IstUtc(today, 0, 5);
        DateTime TodayOrderTime(int minsAgo)
        {
            var t = now.AddMinutes(-minsAgo);
            return t < todayStartUtc ? todayStartUtc : t;
        }
        var p1T3Order = TodayOrderTime(120);
        var p1T3Upload = p1T3Order.AddMinutes(45) <= now ? p1T3Order.AddMinutes(45) : now.AddMinutes(-5);
        if (p1T3Upload <= p1T3Order) p1T3Upload = p1T3Order.AddMinutes(1);
        var p1T4Order = p1T3Upload.AddMinutes(5) <= now ? p1T3Upload.AddMinutes(5) : now;

        var cbcReport = System.Text.Encoding.UTF8.GetBytes("NutriCare Lab Report\nPatient: Lakshmi Devi (UHID-20241)\nTest: Complete Blood Count (CBC)\nResult: Hb 11.8 g/dL, WBC 7,400 /uL, Platelets 2.4 L/uL\nStatus: Reported\n");
        var albuminReport = System.Text.Encoding.UTF8.GetBytes("NutriCare Lab Report\nPatient: Lakshmi Devi (UHID-20241)\nTest: Serum Albumin & Total Protein\nResult: Albumin 3.4 g/dL, Total Protein 6.5 g/dL\nStatus: Reported\n");
        var lftReport = System.Text.Encoding.UTF8.GetBytes("NutriCare Lab Report\nPatient: Lakshmi Devi (UHID-20241)\nTest: Liver Function Test (LFT)\nResult: Bilirubin 0.9 mg/dL, SGOT 28 U/L, SGPT 31 U/L\nStatus: Reported\n");
        var abgReport = System.Text.Encoding.UTF8.GetBytes("NutriCare Lab Report\nPatient: Kiran Rao (UHID-20242)\nTest: Arterial Blood Gas (ABG)\nResult: pH 7.36, pCO2 39 mmHg, HCO3 22 mmol/L\nStatus: Reported\n");
        var abgSummary = System.Text.Encoding.UTF8.GetBytes("NutriCare Lab Attachment\nPatient: Kiran Rao (UHID-20242)\nNote: Repeat lactate 1.4 mmol/L\n");
        var fatimaReport = System.Text.Encoding.UTF8.GetBytes("NutriCare Lab Report\nPatient: Fatima Sheikh (UHID-20247)\nTest: Complete Blood Count (CBC)\nResult: Hb 12.6 g/dL, WBC 6,900 /uL, Platelets 2.6 L/uL\nStatus: Reported\n");

        var seedLabTests = new List<LabTest>
        {
            // P-001 (Lakshmi Devi): 3 different days (2 days ago, yesterday, today x2), OrderNo 1..4
            new LabTest
            {
                Patient = P["P-001"], TestName = "Complete Blood Count (CBC)", Instruction = "Fasting morning sample",
                Priority = LabTestPriority.Low, OrderNo = 1, IsMandatory = true, SortOrder = 1, Status = LabTestStatus.Reported,
                RequestedByDoctor = doc1, RequestedAtUtc = IstUtc(today.AddDays(-2), 8, 30), ReportedAtUtc = IstUtc(today.AddDays(-2), 11, 15), ReportedByUser = nurse1,
                ReportFiles = new List<LabTestReportFile> { new() { FileName = "CBC_Report_Lakshmi.txt", ContentType = "text/plain", SizeBytes = cbcReport.Length, Content = cbcReport, UploadedAtUtc = IstUtc(today.AddDays(-2), 11, 15), UploadedByUser = nurse1 } }
            },
            new LabTest
            {
                Patient = P["P-001"], TestName = "Serum Albumin & Total Protein", Instruction = "Pre-diet nutritional marker",
                Priority = LabTestPriority.High, OrderNo = 2, IsMandatory = false, SortOrder = 1, Status = LabTestStatus.Reported,
                RequestedByDoctor = doc1, RequestedAtUtc = IstUtc(today.AddDays(-1), 9, 15), ReportedAtUtc = IstUtc(today.AddDays(-1), 13, 40), ReportedByUser = nurse1,
                ReportFiles = new List<LabTestReportFile> { new() { FileName = "Albumin_Report_Lakshmi.txt", ContentType = "text/plain", SizeBytes = albuminReport.Length, Content = albuminReport, UploadedAtUtc = IstUtc(today.AddDays(-1), 13, 40), UploadedByUser = nurse1 } }
            },
            new LabTest
            {
                Patient = P["P-001"], TestName = "Liver Function Test (LFT)", Instruction = "Morning sample",
                Priority = LabTestPriority.Low, OrderNo = 3, IsMandatory = true, SortOrder = 1, Status = LabTestStatus.Reported,
                RequestedByDoctor = doc1, RequestedAtUtc = p1T3Order, ReportedAtUtc = p1T3Upload, ReportedByUser = nurse1,
                ReportFiles = new List<LabTestReportFile> { new() { FileName = "LFT_Report_Lakshmi.txt", ContentType = "text/plain", SizeBytes = lftReport.Length, Content = lftReport, UploadedAtUtc = p1T3Upload, UploadedByUser = nurse1 } }
            },
            new LabTest
            {
                Patient = P["P-001"], TestName = "Serum Electrolytes (Na/K/Cl)", Instruction = "Check before evening rounds",
                Priority = LabTestPriority.High, OrderNo = 4, IsMandatory = false, SortOrder = 2, Status = LabTestStatus.Pending,
                RequestedByDoctor = doc1, RequestedAtUtc = p1T4Order
            },
            new LabTest
            {
                Patient = P["P-001"], TestName = "HbA1c", Instruction = "Fasting not required",
                Priority = LabTestPriority.Low, OrderNo = 5, IsMandatory = true, SortOrder = 3, Status = LabTestStatus.Pending,
                RequestedByDoctor = doc1, RequestedAtUtc = p1T4Order.AddMinutes(1)
            },
            // P-002 (Kiran Rao): yesterday (2 files) + today (pending)
            new LabTest
            {
                Patient = P["P-002"], TestName = "Arterial Blood Gas (ABG)", Instruction = "Stat sample from arterial line",
                Priority = LabTestPriority.High, OrderNo = 1, IsMandatory = true, SortOrder = 1, Status = LabTestStatus.Reported,
                RequestedByDoctor = doc1, RequestedAtUtc = IstUtc(today.AddDays(-1), 10, 0), ReportedAtUtc = IstUtc(today.AddDays(-1), 11, 20), ReportedByUser = nurse1,
                ReportFiles = new List<LabTestReportFile>
                {
                    new() { FileName = "ABG_Report_Kiran.txt", ContentType = "text/plain", SizeBytes = abgReport.Length, Content = abgReport, UploadedAtUtc = IstUtc(today.AddDays(-1), 11, 20), UploadedByUser = nurse1 },
                    new() { FileName = "ABG_Lactate_Kiran.txt", ContentType = "text/plain", SizeBytes = abgSummary.Length, Content = abgSummary, UploadedAtUtc = IstUtc(today.AddDays(-1), 12, 5), UploadedByUser = nurse1 }
                }
            },
            new LabTest
            {
                Patient = P["P-002"], TestName = "Blood Culture & Sensitivity", Instruction = "Two peripheral sites before antibiotics",
                Priority = LabTestPriority.High, OrderNo = 2, IsMandatory = true, SortOrder = 2, Status = LabTestStatus.Pending,
                RequestedByDoctor = doc1, RequestedAtUtc = TodayOrderTime(35)
            },
            // P-003 (Aisha Khan): today pending
            new LabTest
            {
                Patient = P["P-003"], TestName = "Lipid Profile", Instruction = null,
                Priority = LabTestPriority.Low, OrderNo = 1, IsMandatory = false, SortOrder = 1, Status = LabTestStatus.Pending,
                RequestedByDoctor = doc1, RequestedAtUtc = TodayOrderTime(25)
            },
            // P-003 has 4 more tests ordered together, none uploaded yet (shows 0/5 in the nurse's Lab Records)
            new LabTest
            {
                Patient = P["P-003"], TestName = "Fasting Blood Sugar", Instruction = "12 hour fasting sample",
                Priority = LabTestPriority.High, OrderNo = 2, IsMandatory = true, SortOrder = 2, Status = LabTestStatus.Pending,
                RequestedByDoctor = doc1, RequestedAtUtc = TodayOrderTime(24)
            },
            new LabTest
            {
                Patient = P["P-003"], TestName = "HbA1c", Instruction = null,
                Priority = LabTestPriority.Low, OrderNo = 3, IsMandatory = false, SortOrder = 3, Status = LabTestStatus.Pending,
                RequestedByDoctor = doc1, RequestedAtUtc = TodayOrderTime(23)
            },
            new LabTest
            {
                Patient = P["P-003"], TestName = "Thyroid Profile (T3, T4, TSH)", Instruction = "Morning sample preferred",
                Priority = LabTestPriority.Low, OrderNo = 4, IsMandatory = false, SortOrder = 4, Status = LabTestStatus.Pending,
                RequestedByDoctor = doc1, RequestedAtUtc = TodayOrderTime(22)
            },
            new LabTest
            {
                Patient = P["P-003"], TestName = "Serum Creatinine", Instruction = "Renal function baseline",
                Priority = LabTestPriority.High, OrderNo = 5, IsMandatory = true, SortOrder = 5, Status = LabTestStatus.Pending,
                RequestedByDoctor = doc1, RequestedAtUtc = TodayOrderTime(21)
            },
            // P-007 (Fatima Sheikh): yesterday reported (empty Investigation today, visible in Lab Reports)
            new LabTest
            {
                Patient = P["P-007"], TestName = "Complete Blood Count (CBC)", Instruction = "Routine follow-up count",
                Priority = LabTestPriority.Low, OrderNo = 1, IsMandatory = false, SortOrder = 1, Status = LabTestStatus.Reported,
                RequestedByDoctor = doc1, RequestedAtUtc = IstUtc(today.AddDays(-1), 8, 0), ReportedAtUtc = IstUtc(today.AddDays(-1), 11, 30), ReportedByUser = nurseW4,
                ReportFiles = new List<LabTestReportFile> { new() { FileName = "CBC_Report_Fatima.txt", ContentType = "text/plain", SizeBytes = fatimaReport.Length, Content = fatimaReport, UploadedAtUtc = IstUtc(today.AddDays(-1), 11, 30), UploadedByUser = nurseW4 } }
            },
            // P-008 (Rohan Kapoor, doc2): today pending
            new LabTest
            {
                Patient = P["P-008"], TestName = "Renal Function Test (RFT)", Instruction = "Monitor creatinine",
                Priority = LabTestPriority.High, OrderNo = 1, IsMandatory = true, SortOrder = 1, Status = LabTestStatus.Pending,
                RequestedByDoctor = doc2, RequestedAtUtc = TodayOrderTime(50)
            }
        };

        // readable unique order numbers: ORD-ddMMyy-<UHID digits>-<n-th order of that patient on that IST day>
        foreach (var grp in seedLabTests.GroupBy(t => (t.Patient.Uhid, Day: t.RequestedAtUtc.AddHours(5.5).Date)))
        {
            var n = 0;
            foreach (var t in grp.OrderBy(t => t.RequestedAtUtc).ThenBy(t => t.OrderNo))
                t.OrderCode = OrderRules.LabOrderCode(t.Patient.Uhid, t.RequestedAtUtc, ++n);
        }
        db.LabTests.AddRange(seedLabTests);

        await db.SaveChangesAsync();

        // ── audit logs (32 seeded entries across roles and dates) ──
        void LogSeed(AppUser actor, string action, string details, int hoursAgo, Patient? pat = null) =>
            db.AuditLogs.Add(new AuditLog
            {
                TimestampUtc = now.AddHours(-hoursAgo),
                UserId = actor.Id, UserName = actor.FullName, StaffId = actor.HospitalId, Role = actor.Role.ToString(),
                Action = action, Details = details, PatientId = pat?.Id, PatientUhid = pat?.Uhid
            });

        LogSeed(admin1, "AdminWardCreated", "Initialized Ward 1..Ward 7 capacity and bed assignments", 96);
        LogSeed(admin1, "AdminUserCreated", "Verified staff accounts across Doctor, Dietitian, Nurse, Kitchen, Transport", 94);
        LogSeed(admin1, "Food added", "F006 (Idli + Sambar)", 92);
        LogSeed(admin1, "Food edited", "F018 (Dosa + Chutney)", 90);
        LogSeed(admin1, "Food added", "F036 (Whey protein shake)", 88);
        LogSeed(admin1, "Food deactivated", "F036 (Whey protein shake)", 86);
        LogSeed(doc1, "Login", doc1.Email, 72);
        LogSeed(doc1, "DoctorReview", "UHID-20241: NPO — Post-operative", 71, P["P-001"]);
        LogSeed(diet1, "ChartSentToNurse", "UHID-20241: NPO — Post-operative", 70, P["P-001"]);
        LogSeed(nurse1, "NpoAcknowledged", "UHID-20241: Post-operative", 69, P["P-001"]);
        LogSeed(doc1, "DoctorReview", "UHID-20242: Parenteral Nutrition → TPN (Total Parenteral Nutrition)", 60, P["P-002"]);
        LogSeed(diet1, "ChartFrozen", "UHID-20242: sent to kitchen", 58, P["P-002"]);
        LogSeed(doc1, "DoctorReview", "UHID-20243: Oral Diet → Payable → Soft Diet", 52, P["P-003"]);
        LogSeed(diet1, "ChartSentToNurse", "UHID-20243: Oral Diet → Payable → Soft Diet", 50, P["P-003"]);
        LogSeed(nurse1, "NurseConfirmed", "UHID-20243: Payable", 49, P["P-003"]);
        LogSeed(diet1, "ChartFrozen", "UHID-20243: sent to kitchen", 48, P["P-003"]);
        LogSeed(doc2, "Login", doc2.Email, 42);
        LogSeed(doc2, "DoctorReview", "UHID-20248: Oral Diet → Payable → Low Residue Diet", 40, P["P-008"]);
        LogSeed(diet1, "ChartSentToNurse", "UHID-20248: Oral Diet → Payable → Low Residue Diet", 38, P["P-008"]);
        LogSeed(nurse2, "NurseDeclined", "UHID-20248: Payable", 36, P["P-008"]);
        LogSeed(nurse2, "QueryRaised", "To Dietitian: Patient declined Payable category for Low Residue Diet", 35, P["P-008"]);
        LogSeed(diet1, "QueryRaised", "To Doctor: Patient declined Payable category. Can category be changed?", 33, P["P-008"]);
        LogSeed(doc1, "LabTestsRequested", "UHID-20241: 2 lab test(s) requested", 28, P["P-001"]);
        LogSeed(nurse1, "LabReportUploaded", "UHID-20241: Complete Blood Count (CBC) (1 file(s))", 24, P["P-001"]);
        LogSeed(doc1, "LabTestsRequested", "UHID-20242: 2 lab test(s) requested", 20, P["P-002"]);
        LogSeed(nurse1, "LabReportUploaded", "UHID-20242: Arterial Blood Gas (ABG) (2 file(s))", 18, P["P-002"]);
        LogSeed(kitchen1, "Login", kitchen1.Email, 14);
        LogSeed(kitchen1, "MealsDispatched", "Ward #1: 5 meal(s) dispatched for Breakfast", 12);
        LogSeed(transport1, "Login", transport1.Email, 11);
        LogSeed(transport1, "MealsDelivered", "5 meal(s) delivered to Ward 1", 10);
        LogSeed(nurse1, "MealReceived", "UHID-20243: Breakfast", 9, P["P-003"]);
        LogSeed(nurse1, "ConsumptionRecorded", "UHID-20243: Breakfast - Fully consumed", 8, P["P-003"]);
        LogSeed(nurse1, "ConsumptionRecorded", "UHID-20243: Mid-Morning - Fully consumed", 7, P["P-003"]);
        LogSeed(nurse1, "Food quality feedback submitted", "UHID-20243: Day 1 Mid-Morning - Very Good", 7, P["P-003"]);
        LogSeed(nurse1, "ConsumptionRecorded", "UHID-20243: Lunch - Partially consumed", 5, P["P-003"]);
        LogSeed(kitchen1, "QueryRaised", "To Dietitian: Ragi flour out of stock, suggest rice porridge", 4, P["P-003"]);
        LogSeed(doc2, "LabTestsRequested", "UHID-20248: 1 lab test(s) requested", 2, P["P-008"]);
        LogSeed(diet1, "Diet plan revised (v2)", "UHID-20243: Day 1 (Dinner)", 1, P["P-003"]);
        LogSeed(admin1, "Login", admin1.Email, 1);

        await db.SaveChangesAsync();
    }
}
