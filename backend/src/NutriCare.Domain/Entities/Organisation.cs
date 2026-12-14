using NutriCare.Domain.Common;

namespace NutriCare.Domain.Entities;

public class Department : BaseEntity
{
    public string Name { get; set; } = "";
    public ICollection<Ward> Wards { get; set; } = new List<Ward>();
}

public class Ward : BaseEntity
{
    public string Name { get; set; } = "";          // "Ward 1"
    public int DepartmentId { get; set; }
    public Department Department { get; set; } = null!;
    public int TotalBeds { get; set; }
    public ICollection<Bed> Beds { get; set; } = new List<Bed>();
}

public class Bed : BaseEntity
{
    public int WardId { get; set; }
    public Ward Ward { get; set; } = null!;
    public string BedNo { get; set; } = "";
}
